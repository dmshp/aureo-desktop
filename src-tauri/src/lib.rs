use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WindowEvent};
use tauri_plugin_autostart::ManagerExt as AutostartManagerExt;
use tauri_plugin_global_shortcut::ShortcutState;

mod commands;
mod db;
mod focus;
mod lyrics;
mod media;
mod notes;
mod reminder;
mod settings;
mod shelf;
mod system;
mod todo;
mod windows;

static QUITTING: AtomicBool = AtomicBool::new(false);
static APP_READY: AtomicBool = AtomicBool::new(false);
static LAST_POSITION_SAVE: AtomicU64 = AtomicU64::new(0);

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn read_close_to_tray(app: &AppHandle) -> bool {
    if let Some(db) = app.try_state::<Mutex<Connection>>() {
        if let Ok(conn) = db.lock() {
            return crate::settings::get(&conn, "close_to_tray")
                .ok()
                .flatten()
                .map(|v| v != "false" && v != "0")
                .unwrap_or(true);
        }
    }
    true
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        windows::notch::toggle_from_hotkey(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let conn = db::init(app.handle())?;
            app.manage(Mutex::new(conn));
            app.manage(windows::notch::NotchUiState::default());

            let db_state = app.state::<Mutex<Connection>>();
            if let Err(e) = windows::notch::init(app.handle(), db_state.inner()) {
                eprintln!("[aureo] notch init error: {e}");
            }

            // Restore posisi MainWindow dari DB (jika masih di monitor yang valid)
            if let Some(win) = app.get_webview_window("main") {
                let saved_pos = {
                    let conn = db_state.lock().ok();
                    conn.and_then(|c| {
                        let x = crate::settings::get(&c, "main_window_x")
                            .ok()
                            .flatten()
                            .and_then(|v| v.parse::<i32>().ok());
                        let y = crate::settings::get(&c, "main_window_y")
                            .ok()
                            .flatten()
                            .and_then(|v| v.parse::<i32>().ok());
                        match (x, y) {
                            (Some(x), Some(y)) => Some((x, y)),
                            _ => None,
                        }
                    })
                };

                if let Some((x, y)) = saved_pos {
                    let monitors = win.available_monitors().unwrap_or_default();
                    let on_screen = monitors.iter().any(|m| {
                        let mp = m.position();
                        let ms = m.size();
                        x >= mp.x
                            && x < mp.x + ms.width as i32
                            && y >= mp.y
                            && y < mp.y + ms.height as i32
                    });
                    if on_screen {
                        let _ = win.set_position(PhysicalPosition::new(x, y));
                    }
                }
            }

            // Sinkronkan autostart & hotkey dari DB
            let startup_enabled = {
                let conn = db_state.lock().ok();
                conn.and_then(|c| crate::settings::get(&c, "startup_enabled").ok().flatten())
                    .map(|v| v == "true" || v == "1")
                    .unwrap_or(false)
            };
            if startup_enabled {
                let _ = app.autolaunch().enable();
            }

            let hotkey = {
                let conn = db_state.lock().ok();
                conn.and_then(|c| {
                    crate::settings::get(&c, "hotkey_toggle_notch")
                        .ok()
                        .flatten()
                })
                .unwrap_or_else(|| "Alt+Space".to_string())
            };
            windows::notch::register_hotkey(app.handle(), &hotkey);

            focus::spawn_worker(app.handle().clone());
            media::spawn_worker(app.handle().clone());
            reminder::spawn_worker(app.handle().clone());
            windows::notch::spawn_fullscreen_watcher(app.handle().clone());

            // Tray
            let show_i = MenuItem::with_id(app, "show", "Tampilkan Aureo", true, None::<&str>)?;
            let toggle_notch_i =
                MenuItem::with_id(app, "toggle_notch", "Toggle Dynamic Notch", true, None::<&str>)?;
            let reposition_i = MenuItem::with_id(
                app,
                "reposition_notch",
                "Pusatkan Notch (Monitor Utama)",
                true,
                None::<&str>,
            )?;
            let settings_i = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &show_i,
                    &toggle_notch_i,
                    &reposition_i,
                    &settings_i,
                    &PredefinedMenuItem::separator(app)?,
                    &quit_i,
                ],
            )?;

            let tray_icon = app
                .default_window_icon()
                .cloned()
                .ok_or_else(|| "ikon aplikasi tidak tersedia".to_string())?;

            let _tray = TrayIconBuilder::with_id("aureo-tray")
                .icon(tray_icon)
                .tooltip("Aureo — Dynamic Notch & Productivity")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "toggle_notch" => windows::notch::toggle_from_hotkey(app),
                    "reposition_notch" => {
                        let db = app.state::<Mutex<Connection>>();
                        if let Err(e) = windows::notch::reposition_to_primary(app, db.inner()) {
                            eprintln!("[aureo] reposition error: {e}");
                        }
                    }
                    "settings" => {
                        show_main_window(app);
                        let _ = app.emit("navigate-tab", "settings");
                    }
                    "quit" => {
                        QUITTING.store(true, Ordering::Relaxed);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            APP_READY.store(true, Ordering::Relaxed);
            Ok(())
        })
        .on_window_event(|window, event| {
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    if window.label() == "main" {
                        if QUITTING.load(Ordering::Relaxed) {
                            return;
                        }
                        let app = window.app_handle().clone();
                        if read_close_to_tray(&app) {
                            api.prevent_close();
                            let _ = window.hide();
                        } else {
                            QUITTING.store(true, Ordering::Relaxed);
                            std::thread::spawn(move || {
                                std::thread::sleep(std::time::Duration::from_millis(120));
                                media::flush_on_exit(&app);
                                app.exit(0);
                            });
                        }
                    }
                }
                WindowEvent::Moved(pos) => {
                    if window.label() == "main" && APP_READY.load(Ordering::Relaxed) {
                        let now = std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);
                        if now.saturating_sub(LAST_POSITION_SAVE.load(Ordering::Relaxed)) > 400 {
                            LAST_POSITION_SAVE.store(now, Ordering::Relaxed);
                            let app = window.app_handle();
                            if let Some(db) = app.try_state::<Mutex<Connection>>() {
                                if let Ok(conn) = db.lock() {
                                    let _ = crate::settings::set(
                                        &conn,
                                        "main_window_x",
                                        &pos.x.to_string(),
                                    );
                                    let _ = crate::settings::set(
                                        &conn,
                                        "main_window_y",
                                        &pos.y.to_string(),
                                    );
                                }
                            }
                        }
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::ping,
            commands::db_health,
            commands::get_db_path,
            commands::get_all_settings,
            commands::set_setting,
            commands::notch_set_expanded,
            commands::notch_reposition,
            commands::notch_reposition_primary,
            commands::test_native_notification,
            commands::get_autostart_status,
            commands::backup_database,
            commands::list_backups,
            commands::restore_database,
            commands::delete_backup,
            focus::focus_get_state,
            focus::focus_start,
            focus::focus_pause,
            focus::focus_resume,
            focus::focus_reset,
            focus::focus_set_mode,
            focus::focus_set_config,
            focus::focus_skip,
            focus::focus_get_stats,
            todo::todo_list,
            todo::todo_create,
            todo::todo_update,
            todo::todo_toggle,
            todo::todo_delete,
            todo::todo_clear_completed,
            todo::todo_categories_list,
            todo::todo_category_create,
            todo::todo_category_delete,
            media::media_get_state,
            media::media_control,
            media::media_seek,
            media::media_get_history,
            media::music_dashboard_get,
            lyrics::lyrics_fetch,
            shelf::shelf_list,
            shelf::shelf_add_paths,
            shelf::shelf_pick_files,
            shelf::shelf_pick_folder,
            shelf::shelf_update,
            shelf::shelf_remove,
            shelf::shelf_open,
            shelf::shelf_start_drag,
            notes::notes_list,
            notes::notes_create,
            notes::notes_update,
            notes::notes_delete,
            system::get_app_version,
            system::system_get_status,
            system::check_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if matches!(
                event,
                tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
            ) {
                media::flush_on_exit(app_handle);
            }
        });
}