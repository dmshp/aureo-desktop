use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

const FOCUS_STATE_KEY: &str = "focus_state";

#[derive(Clone, Serialize, Deserialize)]
pub struct FocusState {
    pub mode: String,          // "work" | "short_break" | "long_break" | "countdown"
    pub status: String,        // "idle" | "running" | "paused"
    pub total_ms: i64,
    pub remaining_ms: i64,
    pub ends_at_ms: Option<i64>,
    pub started_at_ms: Option<i64>,
    pub cycles_completed: i64,
    pub work_duration_min: i64,
    pub short_break_min: i64,
    pub long_break_min: i64,
    pub long_break_interval: i64,
    pub countdown_min: i64,
    pub auto_start_breaks: bool,
    pub auto_start_work: bool,
}

impl Default for FocusState {
    fn default() -> Self {
        Self {
            mode: "work".to_string(),
            status: "idle".to_string(),
            total_ms: 25 * 60 * 1000,
            remaining_ms: 25 * 60 * 1000,
            ends_at_ms: None,
            started_at_ms: None,
            cycles_completed: 0,
            work_duration_min: 25,
            short_break_min: 5,
            long_break_min: 15,
            long_break_interval: 4,
            countdown_min: 10,
            auto_start_breaks: false,
            auto_start_work: false,
        }
    }
}

#[derive(Clone, Serialize)]
pub struct FocusSession {
    pub id: i64,
    pub started_at: String,
    pub duration_seconds: i64,
    pub mode: String,
    pub completed: bool,
}

#[derive(Clone, Serialize)]
pub struct FocusStats {
    pub today_completed: i64,
    pub today_focus_seconds: i64,
    pub week_completed: i64,
    pub week_focus_seconds: i64,
    pub total_completed: i64,
    pub total_focus_seconds: i64,
    pub recent_sessions: Vec<FocusSession>,
}

#[derive(Clone, Serialize)]
pub struct FocusCompletedPayload {
    pub mode: String,
    pub duration_seconds: i64,
    pub next_mode: String,
    pub auto_started: bool,
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn load_state(conn: &Connection) -> FocusState {
    if let Ok(Some(raw)) = crate::settings::get(conn, FOCUS_STATE_KEY) {
        if let Ok(st) = serde_json::from_str::<FocusState>(&raw) {
            return st;
        }
    }
    FocusState::default()
}

fn save_state(conn: &Connection, state: &FocusState) -> Result<(), String> {
    let raw = serde_json::to_string(state).map_err(|e| e.to_string())?;
    crate::settings::set(conn, FOCUS_STATE_KEY, &raw)
}

fn mode_duration_ms(state: &FocusState, mode: &str, override_ms: Option<i64>) -> i64 {
    if let Some(ms) = override_ms {
        return ms.clamp(1_000, 24 * 60 * 60 * 1000);
    }
    let mins = match mode {
        "work" => state.work_duration_min,
        "short_break" => state.short_break_min,
        "long_break" => state.long_break_min,
        "countdown" => state.countdown_min,
        _ => state.work_duration_min,
    };
    mins.max(1) * 60 * 1000
}

#[tauri::command]
pub fn focus_get_state(db: State<'_, Mutex<Connection>>) -> Result<FocusState, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut st = load_state(&conn);
    if st.status == "running" {
        if let Some(ends) = st.ends_at_ms {
            st.remaining_ms = (ends - now_ms()).max(0);
        }
    }
    Ok(st)
}

#[tauri::command]
pub fn focus_start(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    mode: Option<String>,
    duration_seconds: Option<i64>,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    let target_mode = mode.unwrap_or_else(|| state.mode.clone());
    let override_ms = duration_seconds.map(|s| s.max(1) * 1000);
    let total_ms = mode_duration_ms(&state, &target_mode, override_ms);
    let now = now_ms();

    state.mode = target_mode;
    state.status = "running".to_string();
    state.total_ms = total_ms;
    state.remaining_ms = total_ms;
    state.started_at_ms = Some(now);
    state.ends_at_ms = Some(now + total_ms);

    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        save_state(&conn, &state)?;
    }

    let _ = app.emit("focus-state-changed", &state);
    Ok(state)
}

#[tauri::command]
pub fn focus_pause(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    if state.status == "running" {
        let now = now_ms();
        let remaining = state
            .ends_at_ms
            .map(|e| (e - now).max(0))
            .unwrap_or(state.remaining_ms);
        state.status = "paused".to_string();
        state.ends_at_ms = None;
        state.remaining_ms = remaining;

        let conn = db.lock().map_err(|e| e.to_string())?;
        save_state(&conn, &state)?;
        drop(conn);
        let _ = app.emit("focus-state-changed", &state);
    }
    Ok(state)
}

#[tauri::command]
pub fn focus_resume(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    if state.status == "paused" {
        let now = now_ms();
        let remaining = if state.remaining_ms > 0 {
            state.remaining_ms
        } else {
            state.total_ms.max(1000)
        };
        state.status = "running".to_string();
        state.remaining_ms = remaining;
        state.started_at_ms = Some(state.started_at_ms.unwrap_or(now));
        state.ends_at_ms = Some(now + remaining);

        let conn = db.lock().map_err(|e| e.to_string())?;
        save_state(&conn, &state)?;
        drop(conn);
        let _ = app.emit("focus-state-changed", &state);
    }
    Ok(state)
}

#[tauri::command]
pub fn focus_reset(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    mode: Option<String>,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    let target_mode = mode.unwrap_or_else(|| state.mode.clone());
    let total = mode_duration_ms(&state, &target_mode, None);

    state.mode = target_mode;
    state.status = "idle".to_string();
    state.ends_at_ms = None;
    state.started_at_ms = None;
    state.total_ms = total;
    state.remaining_ms = total;

    let conn = db.lock().map_err(|e| e.to_string())?;
    save_state(&conn, &state)?;
    drop(conn);
    let _ = app.emit("focus-state-changed", &state);
    Ok(state)
}

#[tauri::command]
pub fn focus_set_mode(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    mode: String,
    duration_seconds: Option<i64>,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    let override_ms = duration_seconds.map(|s| s.max(1) * 1000);
    let total = mode_duration_ms(&state, &mode, override_ms);

    state.mode = mode;
    state.status = "idle".to_string();
    state.ends_at_ms = None;
    state.started_at_ms = None;
    state.total_ms = total;
    state.remaining_ms = total;

    let conn = db.lock().map_err(|e| e.to_string())?;
    save_state(&conn, &state)?;
    drop(conn);
    let _ = app.emit("focus-state-changed", &state);
    Ok(state)
}

#[tauri::command]
pub fn focus_set_config(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    work_duration_min: i64,
    short_break_min: i64,
    long_break_min: i64,
    long_break_interval: i64,
    countdown_min: i64,
    auto_start_breaks: bool,
    auto_start_work: bool,
) -> Result<FocusState, String> {
    let mut state = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        load_state(&conn)
    };

    state.work_duration_min = work_duration_min.clamp(1, 180);
    state.short_break_min = short_break_min.clamp(1, 60);
    state.long_break_min = long_break_min.clamp(1, 120);
    state.long_break_interval = long_break_interval.clamp(2, 12);
    state.countdown_min = countdown_min.clamp(1, 240);
    state.auto_start_breaks = auto_start_breaks;
    state.auto_start_work = auto_start_work;

    if state.status == "idle" {
        let total = mode_duration_ms(&state, &state.mode, None);
        state.total_ms = total;
        state.remaining_ms = total;
    }

    let conn = db.lock().map_err(|e| e.to_string())?;
    save_state(&conn, &state)?;
    drop(conn);
    let _ = app.emit("focus-state-changed", &state);
    Ok(state)
}

#[tauri::command]
pub fn focus_skip(app: AppHandle) -> Result<FocusState, String> {
    complete_or_skip_internal(&app, false)
}

#[tauri::command]
pub fn focus_get_stats(db: State<'_, Mutex<Connection>>) -> Result<FocusStats, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    let today_completed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_sessions
             WHERE completed = 1 AND mode = 'work'
               AND date(started_at) = date('now', 'localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let today_focus_seconds: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_seconds), 0) FROM focus_sessions
             WHERE completed = 1 AND mode IN ('work', 'countdown')
               AND date(started_at) = date('now', 'localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let week_completed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_sessions
             WHERE completed = 1 AND mode = 'work'
               AND date(started_at) >= date('now', 'localtime', '-6 days')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let week_focus_seconds: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_seconds), 0) FROM focus_sessions
             WHERE completed = 1 AND mode IN ('work', 'countdown')
               AND date(started_at) >= date('now', 'localtime', '-6 days')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_completed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_sessions WHERE completed = 1 AND mode = 'work'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_focus_seconds: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_seconds), 0) FROM focus_sessions
             WHERE completed = 1 AND mode IN ('work', 'countdown')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut stmt = conn
        .prepare(
            "SELECT id, started_at, duration_seconds, mode, completed
             FROM focus_sessions ORDER BY id DESC LIMIT 12",
        )
        .map_err(|e| e.to_string())?;

    let recent_sessions = stmt
        .query_map([], |row| {
            Ok(FocusSession {
                id: row.get(0)?,
                started_at: row.get(1)?,
                duration_seconds: row.get(2)?,
                mode: row.get(3)?,
                completed: row.get::<_, i64>(4)? != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(FocusStats {
        today_completed,
        today_focus_seconds,
        week_completed,
        week_focus_seconds,
        total_completed,
        total_focus_seconds,
        recent_sessions,
    })
}

pub fn spawn_worker(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(400));

        let should_complete = {
            let db = app.state::<Mutex<Connection>>();
            match db.lock() {
                Ok(conn) => {
                    let st = load_state(&conn);
                    st.status == "running"
                        && st.ends_at_ms.map(|e| now_ms() >= e).unwrap_or(false)
                }
                Err(_) => false,
            }
        };

        if should_complete {
            if let Err(e) = complete_or_skip_internal(&app, true) {
                eprintln!("[aureo] focus complete error: {e}");
            }
        }
    });
}

fn complete_or_skip_internal(app: &AppHandle, completed: bool) -> Result<FocusState, String> {
    let db = app.state::<Mutex<Connection>>();
    let conn = db.lock().map_err(|e| e.to_string())?;

    let mut state = load_state(&conn);
    if state.status == "idle" {
        return Ok(state);
    }

    let now = now_ms();
    let started_ms = state.started_at_ms.unwrap_or(now - state.total_ms);

    let duration_seconds = if completed {
        state.total_ms / 1000
    } else if state.status == "running" {
        let remaining = state
            .ends_at_ms
            .map(|e| (e - now).max(0))
            .unwrap_or(state.remaining_ms);
        ((state.total_ms - remaining).max(0)) / 1000
    } else {
        ((state.total_ms - state.remaining_ms).max(0)) / 1000
    };

    conn.execute(
        "INSERT INTO focus_sessions (started_at, duration_seconds, mode, completed)
         VALUES (datetime(?1 / 1000, 'unixepoch', 'localtime'), ?2, ?3, ?4)",
        params![
            started_ms,
            duration_seconds,
            state.mode,
            if completed { 1 } else { 0 }
        ],
    )
    .map_err(|e| e.to_string())?;

    let prev_mode = state.mode.clone();
    if completed && prev_mode == "work" {
        state.cycles_completed += 1;
    }

    let next_mode = match prev_mode.as_str() {
        "work" => {
            if state.cycles_completed > 0
                && state.cycles_completed % state.long_break_interval.max(1) == 0
            {
                "long_break"
            } else {
                "short_break"
            }
        }
        "short_break" | "long_break" => "work",
        "countdown" => "countdown",
        _ => "work",
    };

    let auto_start = completed
        && match next_mode {
            "short_break" | "long_break" => state.auto_start_breaks,
            "work" => state.auto_start_work,
            _ => false,
        };

    let next_total = mode_duration_ms(&state, next_mode, None);
    state.mode = next_mode.to_string();
    state.total_ms = next_total;
    state.remaining_ms = next_total;

    if auto_start {
        state.status = "running".to_string();
        state.started_at_ms = Some(now);
        state.ends_at_ms = Some(now + next_total);
    } else {
        state.status = "idle".to_string();
        state.started_at_ms = None;
        state.ends_at_ms = None;
    }

        save_state(&conn, &state)?;
    drop(conn);

    let _ = app.emit("focus-state-changed", &state);

    if completed {
        // 1) Notifikasi Windows native (jika diaktifkan di Settings)
        let notifications_enabled = {
            let db = app.state::<Mutex<Connection>>();
            db.lock()
                .ok()
                .map(|c| crate::settings::get(&c, "notifications_enabled").ok().flatten())
                .flatten()
                .map(|v| v != "false" && v != "0")
                .unwrap_or(true)
        };

        if notifications_enabled {
            let title = match prev_mode.as_str() {
                "work" => "Sesi fokus selesai",
                "short_break" | "long_break" => "Istirahat selesai",
                "countdown" => "Countdown selesai",
                _ => "Aureo Focus",
            };
            let next_label = match state.mode.as_str() {
                "short_break" => "Short break",
                "long_break" => "Long break",
                "work" => "Sesi fokus",
                "countdown" => "Countdown",
                _ => "Sesi berikutnya",
            };
            let body = if auto_start {
                format!("{} dimulai otomatis.", next_label)
            } else {
                format!("Berikutnya: {}.", next_label)
            };

            let _ = app
                .notification()
                .builder()
                .title(title)
                .body(body)
                .show();
        }

        // 2) Event ke frontend: toast, beep, auto-expand Notch
        let _ = app.emit(
            "focus-completed",
            FocusCompletedPayload {
                mode: prev_mode,
                duration_seconds,
                next_mode: state.mode.clone(),
                auto_started: auto_start,
            },
        );
    }

    Ok(state)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_durations() {
        let st = FocusState::default();
        assert_eq!(mode_duration_ms(&st, "work", None), 25 * 60 * 1000);
        assert_eq!(mode_duration_ms(&st, "short_break", None), 5 * 60 * 1000);
        assert_eq!(mode_duration_ms(&st, "long_break", None), 15 * 60 * 1000);
        assert_eq!(mode_duration_ms(&st, "countdown", None), 10 * 60 * 1000);
        assert_eq!(mode_duration_ms(&st, "work", Some(90_000)), 90_000);
    }
}