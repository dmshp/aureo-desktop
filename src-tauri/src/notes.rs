use rusqlite::{params, Connection};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Clone, Serialize)]
pub struct Note {
    pub id: i64,
    pub title: String,
    pub content: String,
    pub note_date: Option<String>,
    pub updated_at: String,
}

#[tauri::command]
pub fn notes_list(db: State<'_, Mutex<Connection>>) -> Result<Vec<Note>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, COALESCE(title, 'Catatan'), content, note_date, updated_at
             FROM notes
             ORDER BY COALESCE(note_date, '') DESC, updated_at DESC, id DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                note_date: row.get(3)?,
                updated_at: row.get(4)?,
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
pub fn notes_create(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    title: Option<String>,
    content: String,
    note_date: Option<String>,
) -> Result<Note, String> {
    let clean_content = content.trim().to_string();
    if clean_content.is_empty() {
        return Err("Isi catatan tidak boleh kosong".to_string());
    }
    let clean_title = title
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "Catatan".to_string());
    let clean_date = note_date.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });

    let id = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO notes (title, content, note_date, updated_at)
             VALUES (?1, ?2, ?3, datetime('now'))",
            params![clean_title, clean_content, clean_date],
        )
        .map_err(|e| e.to_string())?;
        conn.last_insert_rowid()
    };

    let _ = app.emit("notes-changed", ());
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, COALESCE(title, 'Catatan'), content, note_date, updated_at
         FROM notes WHERE id = ?1",
        [id],
        |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                note_date: row.get(3)?,
                updated_at: row.get(4)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn notes_update(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
    title: Option<String>,
    content: String,
    note_date: Option<String>,
) -> Result<Note, String> {
    let clean_content = content.trim().to_string();
    if clean_content.is_empty() {
        return Err("Isi catatan tidak boleh kosong".to_string());
    }
    let clean_title = title
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "Catatan".to_string());
    let clean_date = note_date.and_then(|d| {
        let t = d.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });

    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        let affected = conn
            .execute(
                "UPDATE notes
                 SET title = ?1, content = ?2, note_date = ?3, updated_at = datetime('now')
                 WHERE id = ?4",
                params![clean_title, clean_content, clean_date, id],
            )
            .map_err(|e| e.to_string())?;
        if affected == 0 {
            return Err("Catatan tidak ditemukan".to_string());
        }
    }

    let _ = app.emit("notes-changed", ());
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, COALESCE(title, 'Catatan'), content, note_date, updated_at
         FROM notes WHERE id = ?1",
        [id],
        |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                note_date: row.get(3)?,
                updated_at: row.get(4)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn notes_delete(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
) -> Result<(), String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM notes WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
    }
    let _ = app.emit("notes-changed", ());
    Ok(())
}