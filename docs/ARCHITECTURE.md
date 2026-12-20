
### 2. `docs/ARCHITECTURE.md`

```markdown
# Arsitektur Aureo

## Ringkasan

Aureo adalah aplikasi Tauri 2 dengan dua window:
- `main` — jendela utama untuk Overview, Music, Focus, To-do, Shelf, Calendar, Settings.
- `notch` — window frameless transparan always-on-top di tengah atas layar.

Frontend React berkomunikasi dengan backend Rust melalui `invoke` command dan event Tauri (`emit`/`listen`).

## Backend Rust (`src-tauri/src/`)

| Modul | Tanggung jawab |
|---|---|
| `main.rs` / `lib.rs` | Entry point, plugin Tauri, tray, close-to-tray, registrasi command, worker background. |
| `db.rs` | Inisialisasi SQLite di AppData, WAL mode, foreign keys, migrasi berversi (`_migrations`). |
| `settings.rs` | Key-value settings di tabel `settings`. |
| `commands.rs` | Command umum: ping, db health, settings, backup, notifikasi tes, autostart status, reposition notch. |
| `windows/notch.rs` | Geometri & posisi Notch (DPI-aware, multi-monitor), expanded state, global hotkey toggle. |
| `focus.rs` | State machine Focus Timer, worker penyelesai sesi, statistik, notifikasi Windows. |
| `todo.rs` | CRUD todo + kategori. |
| `shelf.rs` | CRUD Shelf, dialog file/folder native (`rfd`), buka file via opener. |
| `media.rs` | Worker SMTC Windows (baca metadata, timeline, album art, kontrol play/pause/next/prev/seek), riwayat. |
| `lyrics.rs` | Parser LRC, cache SQLite, file `.lrc` lokal, fetch LRCLIB. |
| `notes.rs` | CRUD catatan dengan tanggal. |
| `system.rs` | Status sistem (`sysinfo`) dan update checker. |
| `reminder.rs` | Worker pengingat to-do jatuh tempo (tiap 30 detik). |

## Database SQLite

Tabel:
- `settings` (key, value, updated_at)
- `todos`, `todo_categories`
- `focus_sessions`
- `shelf_items`
- `notes` (dengan `title`, `note_date` sejak migrasi v3)
- `music_history`
- `lyrics_cache` (migrasi v2)
- `_migrations` (internal)

Migrasi dijalankan berurutan di `db::run_migrations`.

## Event Tauri

| Event | Payload | Pemancar |
|---|---|---|
| `settings-changed` | `{ key, value }` | `set_setting` |
| `focus-state-changed` | `FocusState` | `focus.rs` |
| `focus-completed` | `FocusCompletedPayload` | `focus.rs` |
| `todos-changed` | `()` | `todo.rs` |
| `media-state-changed` | `MediaState` | `media.rs` |
| `shelf-changed` | `()` | `shelf.rs` |
| `notes-changed` | `()` | `notes.rs` |
| `notch-expanded-changed` | `bool` | `windows/notch.rs` |
| `todo-deadline-due` | `{ id, title, deadline }` | `reminder.rs` |
| `navigate-tab` | `string` | Tray menu |

## Frontend (`src/`)

- `stores/` — Zustand: `settingsStore`, `notchStore`, `focusStore`, `todoStore`, `mediaStore`, `shelfStore`, `noteStore`, `toastStore`.
- `lib/` — wrapper `invoke` bertipe per domain.
- `features/` — UI modular per fitur: `notch`, `music`, `focus`, `todo`, `shelf`, `calendar`, `settings`, `system`.
- `components/` — `ToastHost`.
- `styles/` — `tokens.css` (design tokens) + `globals.css` (Tailwind base + transparansi notch).

## Alur Penting

- **Notch expand/collapse**: UI memanggil `notch_set_expanded` → Rust resize window + posisi ulang → emit `notch-expanded-changed` agar UI tetap sinkron saat toggle lewat hotkey/tray.
- **Focus Timer akurat**: state menyimpan `ends_at_ms` absolut. Worker Rust tiap 400ms mengecek apakah waktu habis; UI menghitung sisa waktu dari `ends_at_ms - now`. Aman saat sleep/resume dan restart aplikasi.
- **Media Player**: worker thread SMTC melakukan polling ~600ms, mengemit perubahan ke frontend, dan mencatat riwayat unik.
- **Lyrics**: alur cache SQLite → file `.lrc` lokal → LRCLIB (`/get`, fallback `/search`).
- **Close-to-tray**: `on_window_event` mencegah close MainWindow dan menyembunyikannya; hanya menu tray *Keluar* yang menghentikan aplikasi.