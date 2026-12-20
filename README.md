# Aureo

Aplikasi desktop Windows bergaya **Dynamic Notch** untuk produktivitas harian: Music Player (Windows SMTC), Lyrics sinkron, Focus Timer, To-do List, Shelf, Calendar, Quick Notes, System Status, dan integrasi Windows.

Dibangun dengan **Tauri 2 + Rust + React + TypeScript + Tailwind CSS + SQLite**.

## Fitur

- **Dynamic Notch / Living Notch** — pill di tengah atas layar, mode compact & expanded, animasi, hover/klik, pin, multi-monitor & DPI-aware, opacity, ukuran dapat diatur.
- **Music Player** — membaca & mengontrol Windows Media Session (SMTC): Spotify, YouTube di browser, VLC, Media Player, dll. Metadata, album art, progress seekable, riwayat.
- **Lyrics** — lirik tersinkron dari LRCLIB, cache SQLite, fallback file `.lrc` lokal.
- **Focus Timer** — Pomodoro (work, short break, long break) + countdown, akurat lintas background/sleep/resume, statistik sesi, notifikasi Windows.
- **To-do List** — CRUD, checklist, prioritas, deadline, kategori, filter, clear completed, reminder jatuh tempo.
- **Shelf** — simpan file/folder/shortcut dengan drag-and-drop atau dialog native, grup, label, buka file, indikator file hilang.
- **Calendar & Quick Notes** — kalender bulanan dengan penanda deadline To-do, catatan per tanggal + catatan umum.
- **Settings & Personalization** — dark/light, geometri Notch, animasi, opacity, hotkey, startup Windows, notifikasi, backup database.
- **Windows Integration** — system tray + close-to-tray, startup Windows, global hotkey, notifikasi native, multi-monitor reposition.
- **System Status & Update Checker** — OS, hostname, CPU, RAM, disk, uptime; cek manifest update JSON.

## Prasyarat

- Windows 10 / 11
- Node.js LTS + npm
- Rust (`rustup default stable-msvc`)
- Microsoft C++ Build Tools (workload *Desktop development with C++*)
- WebView2 Runtime (biasanya sudah ada di Windows modern)

## Development

```powershell
npm install
npm run tauri dev