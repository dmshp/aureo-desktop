use rusqlite::Connection;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

#[derive(Clone, Serialize)]
pub struct SettingPayload {
    pub key: String,
    pub value: String,
}

#[tauri::command]
pub fn ping() -> &'static str {
    "pong"
}

#[tauri::command]
pub fn db_health(db: State<'_, Mutex<Connection>>) -> Result<String, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    let version: String = conn
        .query_row("SELECT sqlite_version()", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;

    let tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master \
             WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_migrations'",
            [],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;

    Ok(format!("SQLite {} ({} tabel)", version, tables))
}

#[tauri::command]
pub fn get_db_path(app: AppHandle) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("aureo.db").to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_all_settings(
    db: State<'_, Mutex<Connection>>,
) -> Result<HashMap<String, String>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    crate::settings::get_all(&conn)
}

#[tauri::command]
pub fn set_setting(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    key: String,
    value: String,
) -> Result<(), String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        crate::settings::set(&conn, &key, &value)?;
    }

    if key == "startup_enabled" {
        let enabled = value == "true" || value == "1";
        let res = if enabled {
            app.autolaunch().enable()
        } else {
            app.autolaunch().disable()
        };
        if let Err(e) = res {
            eprintln!("[aureo] autostart toggle error: {e}");
        }
    }

    if key == "hotkey_toggle_notch" {
        crate::windows::notch::register_hotkey(&app, &value);
    }

    let _ = app.emit(
        "settings-changed",
        SettingPayload {
            key: key.clone(),
            value,
        },
    );

    Ok(())
}

#[tauri::command]
pub fn notch_set_expanded(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    expanded: bool,
) -> Result<(), String> {
    crate::windows::notch::set_expanded(&app, db.inner(), expanded)
}

#[tauri::command]
pub fn notch_reposition(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    crate::windows::notch::init(&app, db.inner())
}

#[tauri::command]
pub fn notch_reposition_primary(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<(), String> {
    crate::windows::notch::reposition_to_primary(&app, db.inner())
}

#[tauri::command]
pub fn test_native_notification(app: AppHandle) -> Result<(), String> {
    app.notification()
        .builder()
        .title("Aureo")
        .body("Notifikasi Windows berfungsi.")
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_autostart_status(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn backup_database(app: AppHandle, db: State<'_, Mutex<Connection>>) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backups_dir = dir.join("backups");
    std::fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;

    let now = chrono_now();
    let dest = backups_dir.join(format!("aureo-backup-{}.db", now));
    let dest_str = dest.to_string_lossy().to_string();

    if dest.exists() {
        std::fs::remove_file(&dest).map_err(|e| e.to_string())?;
    }

    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("VACUUM INTO ?1", [&dest_str])
        .map_err(|e| format!("backup gagal: {e}"))?;

    Ok(dest_str)
}

fn chrono_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{}", secs)
}