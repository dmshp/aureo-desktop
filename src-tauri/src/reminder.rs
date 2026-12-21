use rusqlite::{params, Connection};
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

#[derive(Clone, Serialize)]
pub struct DueTodoPayload {
    pub id: i64,
    pub title: String,
    pub deadline: String,
}

fn format_deadline_for_display(dl: &str) -> String {
    let s = dl.replace('T', " ").trim().to_string();
    let parts: Vec<&str> = s.split_whitespace().collect();
    if parts.is_empty() {
        return s;
    }

    let date_part = parts[0];
    let time_part = parts.get(1).copied().unwrap_or("");
    let date_bits: Vec<&str> = date_part.split('-').collect();

    if date_bits.len() == 3 {
        let year = date_bits[0];
        let month: u32 = date_bits[1].parse().unwrap_or(0);
        let day: u32 = date_bits[2].parse().unwrap_or(0);

        let month_names = [
            "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
            "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
        ];
        let m = if (1..=12).contains(&month) {
            month_names[(month - 1) as usize]
        } else {
            date_bits[1]
        };

        let day_str = if day > 0 {
            format!("{}", day)
        } else {
            date_bits[2].to_string()
        };

        if !time_part.is_empty() {
            let time_short: String = time_part.chars().take(5).collect();
            return format!("{} {} {}, {}", day_str, m, year, time_short);
        }
        return format!("{} {} {}", day_str, m, year);
    }

    s
}

pub fn spawn_worker(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(30));
        check_due_todos(&app);
    });
}

fn check_due_todos(app: &AppHandle) {
    let (due_items, notifications_enabled) = {
        let db = match app.try_state::<Mutex<Connection>>() {
            Some(d) => d,
            None => return,
        };
        let conn = match db.lock() {
            Ok(c) => c,
            Err(_) => return,
        };

        let notifications_enabled = crate::settings::get(&conn, "notifications_enabled")
            .ok()
            .flatten()
            .map(|v| v != "false" && v != "0")
            .unwrap_or(true);

        let mut stmt = match conn.prepare(
            "SELECT id, title, deadline
             FROM todos
             WHERE done = 0
               AND deadline IS NOT NULL
               AND deadline != ''
               AND COALESCE(deadline_notified_for, '') != deadline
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

        let mut list: Vec<(i64, String, String)> = Vec::new();
        if let Ok(iter) = rows {
            for item in iter.flatten() {
                list.push(item);
            }
        }

        for (id, _title, deadline) in &list {
            let _ = conn.execute(
                "UPDATE todos SET deadline_notified_for = ?1 WHERE id = ?2",
                params![deadline, id],
            );
        }

        (list, notifications_enabled)
    };

    if due_items.is_empty() {
        return;
    }

    for (id, title, deadline) in due_items {
        let display_deadline = format_deadline_for_display(&deadline);

        let _ = app.emit(
            "todo-deadline-due",
            DueTodoPayload {
                id,
                title: title.clone(),
                deadline: display_deadline.clone(),
            },
        );

        if notifications_enabled {
            let _ = app
                .notification()
                .builder()
                .title("To-do jatuh tempo")
                .body(format!("{} — {}", title, display_deadline))
                .show();
        }
    }
}