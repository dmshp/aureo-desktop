use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

pub const DEFAULT_COMPACT_W: f64 = 280.0;
pub const DEFAULT_COMPACT_H: f64 = 44.0;
pub const DEFAULT_COMPACT_LYRICS_W: f64 = 420.0;
pub const DEFAULT_EXPANDED_W: f64 = 460.0;
pub const DEFAULT_EXPANDED_H: f64 = 220.0;
pub const DEFAULT_LYRICS_H: f64 = 340.0;
pub const DEFAULT_TOP_OFFSET: f64 = 6.0;
pub const DEFAULT_DOCKED_FLARE: f64 = 12.0;

pub struct NotchUiState {
    pub expanded: AtomicBool,
    pub compact_lyrics: AtomicBool,
    pub active_tab: Mutex<String>,
}

impl Default for NotchUiState {
    fn default() -> Self {
        Self {
            expanded: AtomicBool::new(false),
            compact_lyrics: AtomicBool::new(false),
            active_tab: Mutex::new("music".to_string()),
        }
    }
}

fn docked_flare(conn: &Connection) -> f64 {
    crate::settings::f64_or(conn, "notch_docked_flare", DEFAULT_DOCKED_FLARE).clamp(0.0, 28.0)
}

pub fn init(app: &AppHandle, db: &Mutex<Connection>) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    let _ = win.set_skip_taskbar(true);

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = compact_size(&conn);
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);
    let flare = docked_flare(&conn);

    apply_geometry(&win, w, h, top_offset, flare)
}

pub fn reposition_to_primary(app: &AppHandle, db: &Mutex<Connection>) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    let (expanded, compact_lyrics, tab) = app
        .try_state::<NotchUiState>()
        .map(|s| {
            let tab = s
                .active_tab
                .lock()
                .map(|t| t.clone())
                .unwrap_or_else(|_| "music".to_string());
            (
                s.expanded.load(Ordering::Relaxed),
                s.compact_lyrics.load(Ordering::Relaxed),
                tab,
            )
        })
        .unwrap_or((false, false, "music".to_string()));

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = current_size(&conn, expanded, compact_lyrics, &tab);
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);
    let flare = docked_flare(&conn);
    drop(conn);

    apply_geometry(&win, w, h, top_offset, flare)?;
    let _ = win.show();
    Ok(())
}

pub fn set_expanded(
    app: &AppHandle,
    db: &Mutex<Connection>,
    expanded: bool,
    compact_lyrics: Option<bool>,
    active_tab: Option<String>,
) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    let (cl, tab) = if let Some(ui_state) = app.try_state::<NotchUiState>() {
        ui_state.expanded.store(expanded, Ordering::Relaxed);
        if let Some(v) = compact_lyrics {
            ui_state.compact_lyrics.store(v, Ordering::Relaxed);
        }
        if let Some(t) = active_tab.as_ref() {
            if let Ok(mut guard) = ui_state.active_tab.lock() {
                *guard = t.clone();
            }
        }
        let cl = ui_state.compact_lyrics.load(Ordering::Relaxed);
        let tab = ui_state
            .active_tab
            .lock()
            .map(|t| t.clone())
            .unwrap_or_else(|_| "music".to_string());
        (cl, tab)
    } else {
        (compact_lyrics.unwrap_or(false), "music".to_string())
    };

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = current_size(&conn, expanded, cl, &tab);
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);
    let flare = docked_flare(&conn);

    apply_geometry(&win, w, h, top_offset, flare)?;
    let _ = win.show();
    let _ = app.emit("notch-expanded-changed", expanded);
    Ok(())
}

pub fn toggle_from_hotkey(app: &AppHandle) {
    let current = app
        .try_state::<NotchUiState>()
        .map(|s| s.expanded.load(Ordering::Relaxed))
        .unwrap_or(false);
    let next = !current;

    let db = app.state::<Mutex<Connection>>();
    if let Err(e) = set_expanded(app, db.inner(), next, None, None) {
        eprintln!("[aureo] hotkey toggle error: {e}");
    }
}

pub fn register_hotkey(app: &AppHandle, hotkey: &str) {
    if let Err(e) = apply_hotkey(app, None, hotkey) {
        eprintln!("[aureo] {e}");
    }
}

pub fn apply_hotkey(
    app: &AppHandle,
    previous: Option<&str>,
    new_hotkey: &str,
) -> Result<(), String> {
    let clean = new_hotkey.trim();
    if clean.is_empty() {
        return Err("Hotkey tidak boleh kosong".to_string());
    }

    let shortcut: Shortcut = clean
        .parse()
        .map_err(|e| format!("Format hotkey tidak valid: {e}"))?;

    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    if let Err(e) = gs.register(shortcut) {
        if let Some(prev) = previous.map(|s| s.trim()).filter(|s| !s.is_empty()) {
            if let Ok(prev_sc) = prev.parse::<Shortcut>() {
                let _ = gs.register(prev_sc);
            }
        }
        return Err(format!(
            "Hotkey tidak bisa didaftarkan (mungkin sudah dipakai aplikasi lain): {e}"
        ));
    }

    println!("[aureo] global hotkey aktif: {clean}");
    Ok(())
}

fn current_size(
    conn: &Connection,
    expanded: bool,
    compact_lyrics: bool,
    tab: &str,
) -> (f64, f64) {
    if expanded {
        if tab == "music" {
            lyrics_size(conn)
        } else {
            expanded_size(conn)
        }
    } else if compact_lyrics {
        compact_lyrics_size(conn)
    } else {
        compact_size(conn)
    }
}

fn compact_lyrics_size(conn: &Connection) -> (f64, f64) {
    let w = crate::settings::f64_or(
        conn,
        "notch_compact_lyrics_width",
        DEFAULT_COMPACT_LYRICS_W,
    )
    .clamp(320.0, 560.0);
    let h = crate::settings::f64_or(conn, "notch_compact_height", DEFAULT_COMPACT_H);
    (w, h.clamp(32.0, 80.0))
}

fn lyrics_size(conn: &Connection) -> (f64, f64) {
    let (ew, _) = expanded_size(conn);
    let h = crate::settings::f64_or(conn, "notch_lyrics_height", DEFAULT_LYRICS_H)
        .clamp(240.0, 560.0);
    (ew.max(360.0), h)
}

fn compact_size(conn: &Connection) -> (f64, f64) {
    let w = crate::settings::f64_or(conn, "notch_compact_width", DEFAULT_COMPACT_W);
    let h = crate::settings::f64_or(conn, "notch_compact_height", DEFAULT_COMPACT_H);
    (w.clamp(180.0, 480.0), h.clamp(32.0, 80.0))
}

fn expanded_size(conn: &Connection) -> (f64, f64) {
    let w = crate::settings::f64_or(conn, "notch_expanded_width", DEFAULT_EXPANDED_W);
    let h = crate::settings::f64_or(conn, "notch_expanded_height", DEFAULT_EXPANDED_H);
    (w.clamp(320.0, 760.0), h.clamp(140.0, 520.0))
}

fn apply_geometry(
    win: &WebviewWindow,
    logical_w: f64,
    logical_h: f64,
    top_offset: f64,
    flare: f64,
) -> Result<(), String> {
    let docked = top_offset <= 2.0;
    let window_w = if docked {
        logical_w + flare * 2.0
    } else {
        logical_w
    };

    win.set_size(LogicalSize::new(window_w, logical_h))
        .map_err(|e| e.to_string())?;

    let monitor = win
        .current_monitor()
        .map_err(|e| e.to_string())?
        .or_else(|| win.primary_monitor().ok().flatten());

    if let Some(m) = monitor {
        let scale = m.scale_factor();
        let m_size = m.size();
        let m_pos = m.position();

        let w_phys = (window_w * scale).round() as i32;
        let x = m_pos.x + ((m_size.width as i32 - w_phys) / 2).max(0);
        let y = if docked {
            m_pos.y
        } else {
            m_pos.y + (top_offset.clamp(0.0, 120.0) * scale).round() as i32
        };

        win.set_position(PhysicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}