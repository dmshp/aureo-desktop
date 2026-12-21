use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
use windows::Win32::Foundation::SYSTEMTIME;
use windows::Win32::System::SystemInformation::GetLocalTime;

#[derive(Clone, Serialize)]
pub struct SettingPayload {
    pub key: String,
    pub value: String,
}

#[derive(Clone, Serialize)]
pub struct BackupInfo {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_ms: u64,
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
    // Validasi hotkey sebelum menulis apa pun ke database
    if key == "hotkey_toggle_notch" {
        let previous = {
            let conn = db.lock().map_err(|e| e.to_string())?;
            crate::settings::get(&conn, "hotkey_toggle_notch").ok().flatten()
        };
        crate::windows::notch::apply_hotkey(&app, previous.as_deref(), &value)?;
    }

    // Ubah autostart Windows lebih dulu; jika gagal, jangan simpan setting
    if key == "startup_enabled" {
        let enabled = value == "true" || value == "1";
        let res = if enabled {
            app.autolaunch().enable()
        } else {
            app.autolaunch().disable()
        };
        if let Err(e) = res {
            return Err(format!("Gagal mengubah autostart Windows: {e}"));
        }
    }

    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        crate::settings::set(&conn, &key, &value)?;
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
    compact_lyrics: Option<bool>,
    active_tab: Option<String>,
) -> Result<(), String> {
    crate::windows::notch::set_expanded(
        &app,
        db.inner(),
        expanded,
        compact_lyrics,
        active_tab,
    )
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
pub fn backup_database(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backups_dir = dir.join("backups");
    std::fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;

    let dest = unique_backup_path(&backups_dir, "aureo-backup");
    let dest_str = dest.to_string_lossy().to_string();

    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("VACUUM INTO ?1", [&dest_str])
        .map_err(|e| format!("backup gagal: {e}"))?;

    Ok(dest_str)
}

#[tauri::command]
pub fn list_backups(app: AppHandle) -> Result<Vec<BackupInfo>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backups_dir = dir.join("backups");
    if !backups_dir.exists() {
        return Ok(Vec::new());
    }

    let mut out = Vec::new();
    let entries = std::fs::read_dir(&backups_dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("");
        if !ext.eq_ignore_ascii_case("db") {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        out.push(BackupInfo {
            name: path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string(),
            path: path.to_string_lossy().to_string(),
            size_bytes: meta.len(),
            modified_ms,
        });
    }

    out.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    Ok(out)
}

#[tauri::command]
pub fn restore_database(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    path: String,
) -> Result<String, String> {
    let backup_path = PathBuf::from(&path);
    if !backup_path.is_file() {
        return Err("File backup tidak ditemukan".to_string());
    }

    // 1) Validasi file backup adalah SQLite sehat dan database Aureo
    {
        let test_conn = Connection::open_with_flags(&backup_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| format!("Bukan file SQLite yang valid: {e}"))?;

        let check: String = test_conn
            .query_row("PRAGMA quick_check", [], |r| r.get(0))
            .map_err(|e| format!("Gagal memeriksa backup: {e}"))?;
        if !check.eq_ignore_ascii_case("ok") {
            return Err("File backup rusak (quick_check gagal)".to_string());
        }

        let has_migrations: i64 = test_conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='_migrations'",
                [],
                |r| r.get(0),
            )
            .map_err(|e| format!("Gagal membaca skema backup: {e}"))?;
        if has_migrations == 0 {
            return Err("File backup bukan database Aureo".to_string());
        }
    }

    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backups_dir = dir.join("backups");
    std::fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;
    let db_path = dir.join("aureo.db");

    // 2) Backup otomatis kondisi saat ini sebelum ditimpa
    let pre_path = unique_backup_path(&backups_dir, "aureo-pre-restore");
    {
        let pre_str = pre_path.to_string_lossy().to_string();
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("VACUUM INTO ?1", [&pre_str])
            .map_err(|e| format!("gagal membuat backup otomatis: {e}"))?;
    }

    // 3) Ganti database aktif dengan koneksi baru dari file backup
    {
        let mut conn = db.lock().map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

        let placeholder = Connection::open_in_memory().map_err(|e| e.to_string())?;
        let old = std::mem::replace(&mut *conn, placeholder);
        drop(old);

        for suffix in ["-wal", "-shm"] {
            let sidecar = PathBuf::from(format!("{}{}", db_path.display(), suffix));
            if sidecar.exists() {
                let _ = std::fs::remove_file(&sidecar);
            }
        }

        std::fs::copy(&backup_path, &db_path)
            .map_err(|e| format!("Gagal menyalin backup ke database: {e}"))?;

        let mut new_conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
        new_conn
            .pragma_update(None, "journal_mode", &"WAL")
            .map_err(|e| e.to_string())?;
        new_conn
            .pragma_update(None, "foreign_keys", &"ON")
            .map_err(|e| e.to_string())?;

        crate::db::run_migrations(&mut new_conn).map_err(|e| e.to_string())?;

        *conn = new_conn;
    }

    let _ = app.emit("database-restored", ());
    Ok(pre_path.to_string_lossy().to_string())
}

fn local_timestamp_compact() -> String {
    let st: SYSTEMTIME = unsafe { GetLocalTime() };
    format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}",
        st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond
    )
}

fn unique_backup_path(dir: &Path, prefix: &str) -> PathBuf {
    let ts = local_timestamp_compact();
    let mut candidate = dir.join(format!("{prefix}-{ts}.db"));
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("{prefix}-{ts}-{n}.db"));
        n += 1;
    }
    candidate
}

#[tauri::command]
pub fn delete_backup(app: AppHandle, path: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backups_dir = dir.join("backups");

    let canonical_backups = backups_dir
        .canonicalize()
        .unwrap_or_else(|_| backups_dir.clone());

    let backup_path = PathBuf::from(&path);
    let canonical_file = backup_path
        .canonicalize()
        .map_err(|_| "File backup tidak ditemukan".to_string())?;

    if !canonical_file.starts_with(&canonical_backups) {
        return Err("Hanya boleh menghapus file di folder backups".to_string());
    }

    std::fs::remove_file(&canonical_file)
        .map_err(|e| format!("Gagal menghapus backup: {e}"))?;

    Ok(())
}