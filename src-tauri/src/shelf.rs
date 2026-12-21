use rusqlite::{params, Connection};
use serde::Serialize;
use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State, WebviewWindow};
use tauri_plugin_opener::OpenerExt;
use drag::{DragItem, Image, Options};

#[derive(Clone, Serialize)]
pub struct ShelfItem {
    pub id: i64,
    pub path: String,
    pub label: String,
    pub group_name: Option<String>,
    pub exists: bool,
    pub is_dir: bool,
    pub created_at: String,
}

fn row_to_item(row: &rusqlite::Row) -> rusqlite::Result<ShelfItem> {
    let id: i64 = row.get(0)?;
    let path: String = row.get(1)?;
    let label: Option<String> = row.get(2)?;
    let group_name: Option<String> = row.get(3)?;
    let created_at: String = row.get(5)?;

    let p = Path::new(&path);
    let exists = p.exists();
    let is_dir = p.is_dir();
    let fallback_label = p
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.clone());

    Ok(ShelfItem {
        id,
        path,
        label: label.unwrap_or(fallback_label),
        group_name,
        exists,
        is_dir,
        created_at,
    })
}

#[tauri::command]
pub fn shelf_list(db: State<'_, Mutex<Connection>>) -> Result<Vec<ShelfItem>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, path, label, group_name, sort_order, created_at
             FROM shelf_items
             ORDER BY COALESCE(group_name, '') ASC, sort_order ASC, id ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| row_to_item(row))
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn shelf_add_paths(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    paths: Vec<String>,
    group_name: Option<String>,
) -> Result<Vec<ShelfItem>, String> {
    let clean_group = group_name.and_then(|g| {
        let t = g.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });

    let mut added_ids = Vec::new();
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        for raw in paths {
            let path = raw.trim().to_string();
            if path.is_empty() {
                continue;
            }
            let exists: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM shelf_items WHERE path = ?1",
                    [&path],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            if exists > 0 {
                continue;
            }

            let p = Path::new(&path);
            let label = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| path.clone());

            conn.execute(
                "INSERT INTO shelf_items (path, label, group_name) VALUES (?1, ?2, ?3)",
                params![path, label, clean_group],
            )
            .map_err(|e| e.to_string())?;
            added_ids.push(conn.last_insert_rowid());
        }
    }

    let _ = app.emit("shelf-changed", ());
    let all = shelf_list(db)?;
    Ok(all.into_iter().filter(|i| added_ids.contains(&i.id)).collect())
}

#[tauri::command]
pub fn shelf_pick_files(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    group_name: Option<String>,
) -> Result<Vec<ShelfItem>, String> {
    let picked = rfd::FileDialog::new()
        .set_title("Pilih file untuk Shelf")
        .pick_files();

    let Some(paths) = picked else {
        return Ok(Vec::new());
    };

    let str_paths: Vec<String> = paths
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect();

    shelf_add_paths(app, db, str_paths, group_name)
}

#[tauri::command]
pub fn shelf_pick_folder(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    group_name: Option<String>,
) -> Result<Vec<ShelfItem>, String> {
    let picked = rfd::FileDialog::new()
        .set_title("Pilih folder untuk Shelf")
        .pick_folder();

    let Some(dir) = picked else {
        return Ok(Vec::new());
    };

    shelf_add_paths(
        app,
        db,
        vec![dir.to_string_lossy().to_string()],
        group_name,
    )
}

#[tauri::command]
pub fn shelf_update(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
    label: String,
    group_name: Option<String>,
) -> Result<(), String> {
    let clean_label = label.trim().to_string();
    if clean_label.is_empty() {
        return Err("Label tidak boleh kosong".to_string());
    }
    let clean_group = group_name.and_then(|g| {
        let t = g.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });

    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE shelf_items SET label = ?1, group_name = ?2 WHERE id = ?3",
            params![clean_label, clean_group, id],
        )
        .map_err(|e| e.to_string())?;
    }

    let _ = app.emit("shelf-changed", ());
    Ok(())
}

#[tauri::command]
pub fn shelf_remove(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
) -> Result<(), String> {
    {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM shelf_items WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
    }
    let _ = app.emit("shelf-changed", ());
    Ok(())
}

#[tauri::command]
pub fn shelf_open(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    id: i64,
) -> Result<(), String> {
    let path: String = {
        let conn = db.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT path FROM shelf_items WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .map_err(|_| "Item Shelf tidak ditemukan".to_string())?
    };

    if !Path::new(&path).exists() {
        return Err(format!("File/folder tidak ditemukan: {path}"));
    }

    app.opener()
        .open_path(&path, None::<&str>)
        .map_err(|e| format!("Gagal membuka file: {e}"))
}

#[tauri::command]
pub fn shelf_start_drag(window: WebviewWindow, paths: Vec<String>) -> Result<(), String> {
    let path_bufs: Vec<std::path::PathBuf> = paths
        .into_iter()
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty())
        .map(std::path::PathBuf::from)
        .collect();

    if path_bufs.is_empty() {
        return Ok(());
    }

    for p in &path_bufs {
        if !p.exists() {
            return Err(format!("File/folder tidak ditemukan: {}", p.display()));
        }
    }

    // Ikon pratinjau drag: pakai ikon aplikasi yang sudah ada
    let preview = Image::Raw(include_bytes!("../icons/32x32.png").to_vec());

    drag::start_drag(
        &window,
        DragItem::Files(path_bufs),
        preview,
        |result, cursor| {
            println!("[aureo] drag selesai: {:?}, kursor: {:?}", result, cursor);
        },
        Options::default(),
    )
    .map_err(|e| format!("Drag gagal: {e}"))?;

    Ok(())
}