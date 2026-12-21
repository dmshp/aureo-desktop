use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WindowEvent};
use tauri_plugin_autostart::ManagerExt as AutostartManagerExt;
use tauri_plugin_global_shortcut::ShortcutState;

mod commands;
mod db;
mod focus;
mod lyrics;
mod media;
mod settings;
mod shelf;
mod todo;
mod windows;
mod notes;
mod reminder;
mod system;

static QUITTING: AtomicBool = AtomicBool::new(false);

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
            // app.manage(reminder::ReminderState::default());

            let db_state = app.state::<Mutex<Connection>>();
            if let Err(e) = windows::notch::init(app.handle(), db_state.inner()) {
                eprintln!("[aureo] notch init error: {e}");
            }

            // Sinkronkan autostart & global hotkey dari database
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
                conn.and_then(|c| crate::settings::get(&c, "hotkey_toggle_notch").ok().flatten())
                    .unwrap_or_else(|| "Alt+Space".to_string())
            };
            windows::notch::register_hotkey(app.handle(), &hotkey);

            focus::spawn_worker(app.handle().clone());
            media::spawn_worker(app.handle().clone());
            reminder::spawn_worker(app.handle().clone());

            // System tray
            let show_i = MenuItem::with_id(app, "show", "Tampilkan Aureo", true, None::<&str>)?;
            let toggle_notch_i =
                MenuItem::with_id(app, "toggle_notch", "Toggle Dynamic Notch", true, None::<&str>)?;
            let reposition_i =
                MenuItem::with_id(app, "reposition_notch", "Pusatkan Notch (Monitor Utama)", true, None::<&str>)?;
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

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && !QUITTING.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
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