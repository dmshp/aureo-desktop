use base64::Engine;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::sync::mpsc::{self, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::Interface;
use windows::Foundation::IAsyncOperation;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::{DataReader, IInputStream};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use std::sync::Arc;

#[derive(Clone, Serialize, Deserialize)]
pub struct MediaState {
    pub available: bool,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_ms: Option<i64>,
    pub position_ms: i64,
    pub position_updated_at_ms: i64,
    pub is_playing: bool,
    pub album_art: Option<String>,
    pub source_app: Option<String>,
}

impl Default for MediaState {
    fn default() -> Self {
        Self {
            available: false,
            title: None,
            artist: None,
            album: None,
            duration_ms: None,
            position_ms: 0,
            position_updated_at_ms: now_ms(),
            is_playing: false,
            album_art: None,
            source_app: None,
        }
    }
}

#[derive(Clone, Serialize)]
pub struct MusicHistoryItem {
    pub id: i64,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub played_at: String,
}

#[derive(Clone, Serialize)]
pub struct MusicDashboardTopSong {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub play_count: i64,
    pub total_ms: i64,
}

#[derive(Clone, Serialize)]
pub struct MusicDashboard {
    pub total_ms: i64,
    pub total_plays: i64,
    pub unique_songs: i64,
    pub top_songs: Vec<MusicDashboardTopSong>,
}

pub enum MediaCommand {
    GetState(std::sync::mpsc::SyncSender<MediaState>),
    Control(String),
    Seek(i64),
}

#[derive(Clone)]
pub struct MediaHandle(pub Sender<MediaCommand>);

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[derive(Default)]
pub struct MediaPending {
    pub state: Mutex<(Option<i64>, i64)>,
}

fn sync_pending(p: &MediaPending, id: Option<i64>, ms: i64) {
    if let Ok(mut guard) = p.state.lock() {
        *guard = (id, ms);
    }
}

pub fn spawn_worker(app: AppHandle) {
    let (tx, rx) = mpsc::channel::<MediaCommand>();
    app.manage(MediaHandle(tx));

    let pending_arc = Arc::new(MediaPending::default());
    app.manage(pending_arc.clone());

    std::thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let mut last_emitted: Option<MediaState> = None;
        let mut art_cache_key: Option<String> = None;
        let mut art_cache_val: Option<String> = None;
        let mut last_history_key: Option<String> = None;
        let mut current_history_id: Option<i64> = None;
        let mut pending_listened_ms: i64 = 0;
        let mut last_tick = Instant::now();

        loop {
            let now_inst = Instant::now();
            let dt_ms = now_inst.duration_since(last_tick).as_millis() as i64;
            last_tick = now_inst;

            while let Ok(cmd) = rx.try_recv() {
                match cmd {
                    MediaCommand::GetState(reply) => {
                        let st = query_smtc(&mut art_cache_key, &mut art_cache_val)
                            .unwrap_or_default();
                        let _ = reply.send(st);
                    }
                    MediaCommand::Control(action) => {
                        let _ = handle_control(&action);
                    }
                    MediaCommand::Seek(pos) => {
                        let _ = handle_seek(pos);
                    }
                }
            }

            match query_smtc(&mut art_cache_key, &mut art_cache_val) {
                Ok(state) => {
                    if state.available {
                        if let Some(ref title) = state.title {
                            if !title.trim().is_empty() {
                                let key = format!(
                                    "{}|{}",
                                    title,
                                    state.artist.clone().unwrap_or_default()
                                );

                                if last_history_key.as_deref() != Some(key.as_str()) {
                                    flush_listened(
                                        &app,
                                        current_history_id,
                                        &mut pending_listened_ms,
                                        state.duration_ms,
                                    );
                                    last_history_key = Some(key);
                                    current_history_id = record_history(&app, &state);
                                    sync_pending(
                                        &pending_arc,
                                        current_history_id,
                                        pending_listened_ms,
                                    );
                                }

                                if state.is_playing {
                                    // Batasi delta agar sleep/resume tidak dihitung sebagai waktu dengar
                                    let add = dt_ms.clamp(0, 1200);
                                    pending_listened_ms += add;

                                    if pending_listened_ms >= 4000 {
                                        flush_listened(
                                            &app,
                                            current_history_id,
                                            &mut pending_listened_ms,
                                            state.duration_ms,
                                        );
                                    }
                                } else {
                                    flush_listened(
                                        &app,
                                        current_history_id,
                                        &mut pending_listened_ms,
                                        state.duration_ms,
                                    );
                                }

                            }
                        }
                    } else {
                        flush_listened(
                            &app,
                            current_history_id,
                            &mut pending_listened_ms,
                            None,
                        );
                        current_history_id = None;
                        last_history_key = None;
                        sync_pending(&pending_arc, None, 0);
                    }

                    let changed = match &last_emitted {
                        None => true,
                        Some(prev) => {
                            prev.available != state.available
                                || prev.title != state.title
                                || prev.artist != state.artist
                                || prev.is_playing != state.is_playing
                                || prev.album_art != state.album_art
                                || prev.duration_ms != state.duration_ms
                                || (prev.position_ms - state.position_ms).abs() > 1000
                        }
                    };

                    if changed {
                        let _ = app.emit("media-state-changed", &state);
                        last_emitted = Some(state);
                    }
                }
                Err(_) => {
                    flush_listened(
                        &app,
                        current_history_id,
                        &mut pending_listened_ms,
                        None,
                    );
                    current_history_id = None;
                    last_history_key = None;
                    sync_pending(&pending_arc, None, 0);

                    let unavailable = MediaState::default();
                    let changed = last_emitted
                        .as_ref()
                        .map(|p| p.available)
                        .unwrap_or(false);
                    if changed || last_emitted.is_none() {
                        let _ = app.emit("media-state-changed", &unavailable);
                        last_emitted = Some(unavailable);
                    }
                }
            }

            std::thread::sleep(Duration::from_millis(600));
        }
    });
}

fn query_smtc(
    art_cache_key: &mut Option<String>,
    art_cache_val: &mut Option<String>,
) -> Result<MediaState, String> {
    let manager_op: IAsyncOperation<GlobalSystemMediaTransportControlsSessionManager> =
        GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| e.to_string())?;
    let manager = manager_op.get().map_err(|e| e.to_string())?;

    let session = match manager.GetCurrentSession() {
        Ok(s) => s,
        Err(_) => return Ok(MediaState::default()),
    };

    let props_op = session
        .TryGetMediaPropertiesAsync()
        .map_err(|e| e.to_string())?;
    let props = props_op.get().map_err(|e| e.to_string())?;

    let title = props
        .Title()
        .ok()
        .map(|h| h.to_string_lossy())
        .filter(|s| !s.trim().is_empty());
    let artist = props
        .Artist()
        .ok()
        .map(|h| h.to_string_lossy())
        .filter(|s| !s.trim().is_empty());
    let album = props
        .AlbumTitle()
        .ok()
        .map(|h| h.to_string_lossy())
        .filter(|s| !s.trim().is_empty());

    let is_playing = session
        .GetPlaybackInfo()
        .ok()
        .and_then(|i| i.PlaybackStatus().ok())
        .map(|s| s == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    let (position_ms, duration_ms) = match session.GetTimelineProperties() {
        Ok(tl) => {
            let pos = tl
                .Position()
                .map(|ts| ts.Duration / 10_000)
                .unwrap_or(0);
            let end = tl
                .EndTime()
                .map(|ts| ts.Duration / 10_000)
                .unwrap_or(0);
            (pos, if end > 0 { Some(end) } else { None })
        }
        Err(_) => (0, None),
    };

    let source_app = session
        .SourceAppUserModelId()
        .ok()
        .map(|h| h.to_string_lossy());

    let cache_key = format!(
        "{}|{}|{}",
        title.clone().unwrap_or_default(),
        artist.clone().unwrap_or_default(),
        album.clone().unwrap_or_default()
    );

    if art_cache_key.as_deref() != Some(cache_key.as_str()) {
        let art = extract_thumbnail(&props).ok().flatten();
        *art_cache_key = Some(cache_key);
        *art_cache_val = art;
    }

    Ok(MediaState {
        available: title.is_some(),
        title,
        artist,
        album,
        duration_ms,
        position_ms,
        position_updated_at_ms: now_ms(),
        is_playing,
        album_art: art_cache_val.clone(),
        source_app,
    })
}

fn extract_thumbnail(
    props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Result<Option<String>, String> {
    let thumb_ref = match props.Thumbnail() {
        Ok(t) => t,
        Err(_) => return Ok(None),
    };
    let stream_op = thumb_ref.OpenReadAsync().map_err(|e| e.to_string())?;
    let stream = stream_op.get().map_err(|e| e.to_string())?;
    let size = stream.Size().map_err(|e| e.to_string())? as u32;
    if size == 0 || size > 4 * 1024 * 1024 {
        return Ok(None);
    }

    let input_stream: IInputStream = stream.cast().map_err(|e| e.to_string())?;
    let reader = DataReader::CreateDataReader(&input_stream).map_err(|e| e.to_string())?;
    reader
        .LoadAsync(size)
        .map_err(|e| e.to_string())?
        .get()
        .map_err(|e| e.to_string())?;
    let mut buf = vec![0u8; size as usize];
    reader.ReadBytes(&mut buf).map_err(|e| e.to_string())?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
    let mime = if buf.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else {
        "image/jpeg"
    };
    Ok(Some(format!("data:{};base64,{}", mime, b64)))
}

fn handle_control(action: &str) -> Result<(), String> {
    let manager_op = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| e.to_string())?;
    let manager = manager_op.get().map_err(|e| e.to_string())?;
    let session = manager.GetCurrentSession().map_err(|e| e.to_string())?;

    match action {
        "play" => {
            let _ = session.TryPlayAsync().map_err(|e| e.to_string())?.get();
        }
        "pause" => {
            let _ = session.TryPauseAsync().map_err(|e| e.to_string())?.get();
        }
        "toggle" => {
            let _ = session
                .TryTogglePlayPauseAsync()
                .map_err(|e| e.to_string())?
                .get();
        }
        "next" => {
            let _ = session.TrySkipNextAsync().map_err(|e| e.to_string())?.get();
        }
        "prev" => {
            let _ = session
                .TrySkipPreviousAsync()
                .map_err(|e| e.to_string())?
                .get();
        }
        _ => {}
    }
    Ok(())
}

fn handle_seek(position_ms: i64) -> Result<(), String> {
    let manager_op = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| e.to_string())?;
    let manager = manager_op.get().map_err(|e| e.to_string())?;
    let session = manager.GetCurrentSession().map_err(|e| e.to_string())?;
    let ticks = (position_ms.max(0) as i64) * 10_000;
    let _ = session
        .TryChangePlaybackPositionAsync(ticks)
        .map_err(|e| e.to_string())?
        .get();
    Ok(())
}

fn record_history(app: &AppHandle, state: &MediaState) -> Option<i64> {
    let db = app.try_state::<Mutex<Connection>>()?;
    let conn = db.lock().ok()?;

    let existing_id: Option<i64> = conn
        .query_row(
            "SELECT id FROM music_history
             WHERE COALESCE(title,'') = COALESCE(?1,'')
               AND COALESCE(artist,'') = COALESCE(?2,'')
               AND played_at >= datetime('now', '-5 minutes')
             ORDER BY id DESC LIMIT 1",
            params![state.title, state.artist],
            |r| r.get(0),
        )
        .ok();

    if let Some(id) = existing_id {
        let _ = conn.execute(
            "UPDATE music_history
             SET duration_ms = COALESCE(NULLIF(duration_ms, 0), ?1)
             WHERE id = ?2",
            params![state.duration_ms, id],
        );
        return Some(id);
    }

    let _ = conn.execute(
        "INSERT INTO music_history (title, artist, album, duration_ms)
         VALUES (?1, ?2, ?3, ?4)",
        params![state.title, state.artist, state.album, state.duration_ms],
    );
    Some(conn.last_insert_rowid())
}

fn flush_listened(
    app: &AppHandle,
    id: Option<i64>,
    pending: &mut i64,
    duration_ms: Option<i64>,
) {
    if *pending <= 0 {
        return;
    }
    if let Some(hid) = id {
        if let Some(db) = app.try_state::<Mutex<Connection>>() {
            if let Ok(conn) = db.lock() {
                let _ = conn.execute(
                    "UPDATE music_history
                     SET listened_ms = listened_ms + ?1,
                         duration_ms = COALESCE(NULLIF(duration_ms, 0), ?2)
                     WHERE id = ?3",
                    params![*pending, duration_ms, hid],
                );
            }
        }
    }
    *pending = 0;
}

#[tauri::command]
pub fn media_get_state(handle: State<'_, MediaHandle>) -> Result<MediaState, String> {
    let (tx, rx) = mpsc::sync_channel(1);
    handle
        .0
        .send(MediaCommand::GetState(tx))
        .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(2))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn media_control(handle: State<'_, MediaHandle>, action: String) -> Result<(), String> {
    handle
        .0
        .send(MediaCommand::Control(action))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn media_seek(handle: State<'_, MediaHandle>, position_ms: i64) -> Result<(), String> {
    handle
        .0
        .send(MediaCommand::Seek(position_ms))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn media_get_history(db: State<'_, Mutex<Connection>>) -> Result<Vec<MusicHistoryItem>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, title, artist, album, played_at
             FROM music_history ORDER BY id DESC LIMIT 20",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(MusicHistoryItem {
                id: row.get(0)?,
                title: row.get(1)?,
                artist: row.get(2)?,
                album: row.get(3)?,
                played_at: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            out.push(item);
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn music_dashboard_get(
    db: State<'_, Mutex<Connection>>,
    range: String,
    from: Option<String>,
    to: Option<String>,
) -> Result<MusicDashboard, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    let filter = match range.as_str() {
        "today" => "date(played_at, 'localtime') = date('now', 'localtime')".to_string(),
        "week" => {
            "date(played_at, 'localtime') >= date('now', 'localtime', '-6 days')".to_string()
        }
        "month" => {
            "strftime('%Y-%m', played_at, 'localtime') = strftime('%Y-%m', 'now', 'localtime')"
                .to_string()
        }
        "all" => "1 = 1".to_string(),
        "custom" => {
            let f = from
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "1970-01-01".to_string());
            let t = to
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "2999-12-31".to_string());
            format!(
                "date(played_at, 'localtime') >= date('{}') AND date(played_at, 'localtime') <= date('{}')",
                f.replace('\'', ""),
                t.replace('\'', "")
            )
        }
        _ => "date(played_at, 'localtime') = date('now', 'localtime')".to_string(),
    };

    let ms_expr = "COALESCE(listened_ms, 0)";

    let total_sql = format!(
        "SELECT COALESCE(SUM({ms_expr}), 0), COUNT(*),
                COUNT(DISTINCT LOWER(TRIM(COALESCE(title,''))) || '|' || LOWER(TRIM(COALESCE(artist,''))))
         FROM music_history
         WHERE {filter} AND title IS NOT NULL AND TRIM(title) != ''"
    );

    let (total_ms, total_plays, unique_songs): (i64, i64, i64) = conn
        .query_row(&total_sql, [], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| e.to_string())?;

    let top_sql = format!(
        "SELECT title, artist, album, COUNT(*) AS play_count, SUM({ms_expr}) AS total_ms
         FROM music_history
         WHERE {filter} AND title IS NOT NULL AND TRIM(title) != ''
         GROUP BY LOWER(TRIM(title)), LOWER(TRIM(COALESCE(artist,'')))
         ORDER BY play_count DESC, total_ms DESC
         LIMIT 3"
    );

    let mut stmt = conn.prepare(&top_sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(MusicDashboardTopSong {
                title: row.get(0)?,
                artist: row.get(1)?,
                album: row.get(2)?,
                play_count: row.get(3)?,
                total_ms: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut top_songs = Vec::new();
    for r in rows {
        top_songs.push(r.map_err(|e| e.to_string())?);
    }

    Ok(MusicDashboard {
        total_ms,
        total_plays,
        unique_songs,
        top_songs,
    })
}

pub fn flush_on_exit(app: &AppHandle) {
    let pending_arc = match app.try_state::<Arc<MediaPending>>() {
        Some(s) => s.inner().clone(),
        None => return,
    };

    let (id, pending) = match pending_arc.state.lock() {
        Ok(g) => *g,
        Err(_) => return,
    };

    if pending <= 0 {
        return;
    }

    let Some(hid) = id else {
        return;
    };

    if let Some(db) = app.try_state::<Mutex<Connection>>() {
        if let Ok(conn) = db.lock() {
            let _ = conn.execute(
                "UPDATE music_history SET listened_ms = listened_ms + ?1 WHERE id = ?2",
                params![pending, hid],
            );
        }
    }

    if let Ok(mut g) = pending_arc.state.lock() {
        g.1 = 0;
    }
}