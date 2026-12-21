use rusqlite::{params, Connection};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Clone, Serialize)]
pub struct TodoCategory {
    pub id: i64,
    pub name: String,
}

#[derive(Clone, Serialize)]
pub struct Todo {
    pub id: i64,
    pub title: String,
    pub description: Option<String>,
    pub done: bool,
    pub priority: i64,
    pub deadline: Option<String>,
    pub category_id: Option<i64>,
    pub category_name: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

fn get_todo_by_id(conn: &Connection, id: i64) -> Result<Todo, String> {
    conn.query_row(
        "SELECT t.id, t.title, t.description, t.done, t.priority, t.deadline,
                t.category_id, c.name, t.created_at, t.updated_at
         FROM todos t
         LEFT JOIN todo_categories c ON c.id = t.category_id
         WHERE t.id = ?1",
        [id],
        |row| {
            Ok(Todo {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get(2)?,
                done: row.get::<_, i64>(3)? != 0,
                priority: row.get(4)?,
                deadline: row.get(5)?,
                category_id: row.get(6)?,
                category_name: row.get(7)?,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn todo_list(db: State<'_, Mutex<Connection>>) -> Result<Vec<Todo>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.title, t.description, t.done, t.priority, t.deadline,
                    t.category_id, c.name, t.created_at, t.updated_at
             FROM todos t
             LEFT JOIN todo_categories c ON c.id = t.category_id
             ORDER BY t.done ASC,
                      t.priority DESC,
                      CASE WHEN t.deadline IS NULL THEN 1 ELSE 0 END ASC,
                      t.deadline ASC,
                      t.id DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(Todo {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get(2)?,
                done: row.get::<_, i64>(3)? != 0,
                priority: row.get(4)?,
                deadline: row.get(5)?,
                category_id: row.get(6)?,
                category_name: row.get(7)?,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn todo_create(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    title: String,
    description: Option<String>,
    priority: Option<i64>,
    deadline: Option<String>,
    category_id: Option<i64>,
) -> Result<Todo, String> {
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err("Judul tugas tidak boleh kosong".to_string());
    }
    let desc = description.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });
    let dl = deadline.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });
    let prio = priority.unwrap_or(1).clamp(0, 2);

    let id = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO todos (title, description, priority, deadline, category_id)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![clean_title, desc, prio, dl, category_id],
        )
        .map_err(|e| e.to_string())?;
        conn.last_insert_rowid()
    };

    let _ = app.emit("todos-changed", ());
    let conn = db.lock().map_err(|e| e.to_string())?;
    get_todo_by_id(&conn, id)
}

#[tauri::command]
pub fn todo_update(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
    title: String,
    description: Option<String>,
    done: bool,
    priority: i64,
    deadline: Option<String>,
    category_id: Option<i64>,
) -> Result<Todo, String> {
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err("Judul tugas tidak boleh kosong".to_string());
    }
    let desc = description.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });
    let dl = deadline.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });
    let prio = priority.clamp(0, 2);

    {
        let conn = db.lock().map_err(|e| e.to_string())?;
                let affected = conn
            .execute(
                "UPDATE todos
                 SET title = ?1,
                     description = ?2,
                     done = ?3,
                     priority = ?4,
                     deadline_notified_for = CASE
                         WHEN COALESCE(deadline, '') = COALESCE(?5, '') THEN deadline_notified_for
                         ELSE NULL
                     END,
                     deadline = ?5,
                     category_id = ?6,
                     updated_at = datetime('now')
                 WHERE id = ?7",
                params![
                    clean_title,
                    desc,
                    if done { 1 } else { 0 },
                    prio,
                    dl,
                    category_id,
                    id
                ],
            )
            .map_err(|e| e.to_string())?;
        if affected == 0 {
            return Err("Tugas tidak ditemukan".to_string());
        }
    }

    let _ = app.emit("todos-changed", ());
    let conn = db.lock().map_err(|e| e.to_string())?;
    get_todo_by_id(&conn, id)
}

#[tauri::command]
pub fn todo_toggle(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
    done: bool,
) -> Result<Todo, String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        let affected = conn
            .execute(
                "UPDATE todos
                 SET done = ?1,
                     deadline_notified_for = CASE WHEN ?1 = 0 THEN NULL ELSE deadline_notified_for END,
                     updated_at = datetime('now')
                 WHERE id = ?2",
                params![if done { 1 } else { 0 }, id],
            )
            .map_err(|e| e.to_string())?;
        if affected == 0 {
            return Err("Tugas tidak ditemukan".to_string());
        }
    }
    let _ = app.emit("todos-changed", ());
    let conn = db.lock().map_err(|e| e.to_string())?;
    get_todo_by_id(&conn, id)
}

#[tauri::command]
pub fn todo_delete(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
) -> Result<(), String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM todos WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
    }
    let _ = app.emit("todos-changed", ());
    Ok(())
}

#[tauri::command]
pub fn todo_clear_completed(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
) -> Result<usize, String> {
    let removed = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM todos WHERE done = 1", [])
            .map_err(|e| e.to_string())?
    };
    let _ = app.emit("todos-changed", ());
    Ok(removed)
}

#[tauri::command]
pub fn todo_categories_list(
    db: State<'_, Mutex<Connection>>,
) -> Result<Vec<TodoCategory>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name FROM todo_categories ORDER BY name COLLATE NOCASE ASC")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(TodoCategory {
                id: row.get(0)?,
                name: row.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn todo_category_create(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    name: String,
) -> Result<TodoCategory, String> {
    let clean = name.trim().to_string();
    if clean.is_empty() {
        return Err("Nama kategori tidak boleh kosong".to_string());
    }

    let cat = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT OR IGNORE INTO todo_categories (name) VALUES (?1)",
            [&clean],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, name FROM todo_categories WHERE name = ?1",
            [&clean],
            |row| {
                Ok(TodoCategory {
                    id: row.get(0)?,
                    name: row.get(1)?,
                })
            },
        )
        .map_err(|e| e.to_string())?
    };

    let _ = app.emit("todos-changed", ());
    Ok(cat)
}

#[tauri::command]
pub fn todo_category_delete(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
) -> Result<(), String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE todos SET category_id = NULL WHERE category_id = ?1", [id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM todo_categories WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
    }
    let _ = app.emit("todos-changed", ());
    Ok(())
}