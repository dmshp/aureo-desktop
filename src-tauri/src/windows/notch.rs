use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

pub const DEFAULT_COMPACT_W: f64 = 280.0;
pub const DEFAULT_COMPACT_H: f64 = 44.0;
pub const DEFAULT_EXPANDED_W: f64 = 460.0;
pub const DEFAULT_EXPANDED_H: f64 = 220.0;
pub const DEFAULT_TOP_OFFSET: f64 = 6.0;

pub struct NotchUiState {
    pub expanded: AtomicBool,
}

impl Default for NotchUiState {
    fn default() -> Self {
        Self {
            expanded: AtomicBool::new(false),
        }
    }
}

pub fn init(app: &AppHandle, db: &Mutex<Connection>) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    let _ = win.set_skip_taskbar(true);

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = compact_size(&conn);
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);

    apply_geometry(&win, w, h, top_offset)
}

pub fn reposition_to_primary(app: &AppHandle, db: &Mutex<Connection>) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    let expanded = app
        .try_state::<NotchUiState>()
        .map(|s| s.expanded.load(Ordering::Relaxed))
        .unwrap_or(false);

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = if expanded {
        expanded_size(&conn)
    } else {
        compact_size(&conn)
    };
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);
    drop(conn);

    win.set_size(LogicalSize::new(w, h))
        .map_err(|e| e.to_string())?;

    let primary = win.primary_monitor().ok().flatten();
    if let Some(m) = primary {
        let scale = m.scale_factor();
        let m_size = m.size();
        let m_pos = m.position();

        let w_phys = (w * scale).round() as i32;
        let x = m_pos.x + ((m_size.width as i32 - w_phys) / 2).max(0);
        let y = m_pos.y + (top_offset.clamp(0.0, 120.0) * scale).round() as i32;

        win.set_position(PhysicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
    }

    let _ = win.show();
    Ok(())
}

pub fn set_expanded(
    app: &AppHandle,
    db: &Mutex<Connection>,
    expanded: bool,
) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "notch window tidak ditemukan".to_string())?;

    if let Some(ui_state) = app.try_state::<NotchUiState>() {
        ui_state.expanded.store(expanded, Ordering::Relaxed);
    }

    let conn = db.lock().map_err(|e| e.to_string())?;
    let (w, h) = if expanded {
        expanded_size(&conn)
    } else {
        compact_size(&conn)
    };
    let top_offset = crate::settings::f64_or(&conn, "notch_top_offset", DEFAULT_TOP_OFFSET);

    apply_geometry(&win, w, h, top_offset)?;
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
    if let Err(e) = set_expanded(app, db.inner(), next) {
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
        // Pulihkan hotkey lama jika pendaftaran baru gagal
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
) -> Result<(), String> {
    win.set_size(LogicalSize::new(logical_w, logical_h))
        .map_err(|e| e.to_string())?;

    let monitor = win
        .current_monitor()
        .map_err(|e| e.to_string())?
        .or_else(|| win.primary_monitor().ok().flatten());

    if let Some(m) = monitor {
        let scale = m.scale_factor();
        let m_size = m.size();
        let m_pos = m.position();

        let w_phys = (logical_w * scale).round() as i32;
        let x = m_pos.x + ((m_size.width as i32 - w_phys) / 2).max(0);
        let y = m_pos.y + (top_offset.clamp(0.0, 120.0) * scale).round() as i32;

        win.set_position(PhysicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}