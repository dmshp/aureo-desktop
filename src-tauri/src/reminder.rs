use rusqlite::Connection;
use serde::Serialize;
use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

#[derive(Default)]
pub struct ReminderState {
    pub notified: Mutex<HashSet<String>>,
}

#[derive(Clone, Serialize)]
pub struct DueTodoPayload {
    pub id: i64,
    pub title: String,
    pub deadline: String,
}

pub fn spawn_worker(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(30));
        check_due_todos(&app);
    });
}

fn check_due_todos(app: &AppHandle) {
    let due_items: Vec<(i64, String, String)> = {
        let db = match app.try_state::<Mutex<Connection>>() {
            Some(d) => d,
            None => return,
        };
        let conn = match db.lock() {
            Ok(c) => c,
            Err(_) => return,
        };

        let mut stmt = match conn.prepare(
            "SELECT id, title, deadline
             FROM todos
             WHERE done = 0
               AND deadline IS NOT NULL
               AND deadline != ''
               AND datetime(deadline) <= datetime('now', 'localtime')
               AND datetime(deadline) >= datetime('now', 'localtime', '-24 hours')",
        ) {
            Ok(s) => s,
            Err(_) => return,
        };

        let rows = stmt.query_map([], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        });

        let mut list = Vec::new();
        if let Ok(iter) = rows {
            for item in iter.flatten() {
                list.push(item);
            }
        }
        list
    };

    if due_items.is_empty() {
        return;
    }

    let notifications_enabled = {
        let db = app.try_state::<Mutex<Connection>>();
        db.and_then(|d| d.lock().ok().map(|c| {
            crate::settings::get(&c, "notifications_enabled")
                .ok()
                .flatten()
                .map(|v| v != "false" && v != "0")
                .unwrap_or(true)
        }))
        .unwrap_or(true)
    };

    let reminder_state = app.try_state::<ReminderState>();

    for (id, title, deadline) in due_items {
        let key = format!("{}|{}", id, deadline);
        if let Some(state) = &reminder_state {
            if let Ok(mut notified) = state.notified.lock() {
                if notified.contains(&key) {
                    continue;
                }
                notified.insert(key);
            }
        }

        let _ = app.emit(
            "todo-deadline-due",
            DueTodoPayload {
                id,
                title: title.clone(),
                deadline: deadline.clone(),
            },
        );

        if notifications_enabled {
            let _ = app
                .notification()
                .builder()
                .title("To-do jatuh tempo")
                .body(format!("{} — {}", title, deadline))
                .show();
        }
    }
}