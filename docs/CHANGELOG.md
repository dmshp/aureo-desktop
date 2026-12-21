
### 4. `CHANGELOG.md`

```markdown
# Changelog

## v0.1.4 — Shelf Drag & Drop Experience

### Fitur Baru
- **Drop ke pill Notch**: menarik file/folder dari Explorer ke pill Dynamic Notch otomatis membuka Notch, berpindah ke tab Shelf, dan menambahkan item ke Shelf. Border Notch menyala saat drag berada di atas pill.
- **Drag-out dari Shelf**: item Shelf dapat ditarik keluar ke aplikasi lain (Explorer, browser untuk upload, WhatsApp, dll.) sebagai file nyata via native `DoDragDrop` (`drag` crate).
- **Multi-select di MainWindow Shelf**: klik item memilih single, `Ctrl+Click`/`Shift+Click` menambah/mengurangi pilihan; saat drag dimulai pada item terpilih, semua item terpilih ikut ditarik.
- Drag-out juga tersedia di tab Shelf pada Dynamic Notch (single item).

### Perbaikan
- NotchWindow kini menangani event drag-drop langsung (tab Shelf Notch tidak lagi punya listener drag-drop sendiri; menerima drop dilakukan oleh NotchWindow).
- Indikator drag-over pada container Notch memberi umpan balik visual saat file dibawa ke atas pill.

### Teknis
- Dependency baru: `drag = "2"`.
- Command baru: `shelf_start_drag(window, paths)`.

## v0.1.3 — Polish UX & Stabilitas Kecil

### Perbaikan
- Format tanggal reminder to-do dan notifikasi Windows kini ramah dibaca: `21 Des 2026, 14:59`.
- Dynamic Notch compact bar: tampilan kanan disederhanakan menjadi jam saja (`18.13`) saat berbentuk pil; saat expanded menampilkan tanggal lengkap + jam (`Senin, 21 Des 2026 · 18.13`).
- Ikon panah (chevron) di compact bar dihapus; klik/hover tetap membuka/menutup Notch.
- Animasi equalizer di compact bar mengikuti setting `Animasi` di Settings (statis bila animasi dimatikan).
- Dynamic Notch otomatis mengecil saat window kehilangan fokus (kecuali sedang di-pin).
- Daftar backup di Settings kini mendukung hapus file backup (dengan konfirmasi) selain restore.
- Flush waktu mendengarkan terakhir saat aplikasi ditutup agar Listening Dashboard tidak kehilangan beberapa detik terakhir.
- Cast `update_manifest_url` di Overview dibersihkan; URL manifest tersimpan dan dimuat bertipe aman.
- Listening Dashboard rentang Custom: jika tanggal `Dari > Sampai`, otomatis ditukar dengan indikator ringan.
- Shortcut keyboard pada Dynamic Notch saat expanded: `Esc` mengecilkan, `Tab` / `Shift+Tab` atau `1–4` pindah tab, `Space` play/pause di tab Music (diabaikan saat mengetik di input).
- Tooltip tombol mode lirik diperjelas.

## v0.1.2 — Dynamic Notch Music Experience & Listening Dashboard

### Perubahan Dynamic Notch
- Compact bar default kini bersih: hanya `Aureo` di kiri dan jam di kanan. Saat musik diputar, bagian tengah menampilkan animasi equalizer.
- Mode lirik di compact bar (toggle di tab Music Notch):
  - Pill melebar (default 420, dapat diatur di Settings).
  - Menampilkan cover album + baris lirik aktif di tengah (fallback ke `Judul — Artis` bila lirik belum tersedia).
  - Nama aplikasi dan jam disembunyikan saat mode lirik aktif dan ada media.
- Tab Music pada expanded Notch selalu menampilkan lirik penuh yang dapat di-scroll dengan highlight baris aktif dan auto-scroll internal; tinggi panel Music dapat diatur (default 340).
- Toggle lirik hanya memengaruhi compact bar; tampilan expanded Music tidak lagi berubah berdasarkan toggle.
- Auto-scroll lirik diperbaiki: hanya menggulir kontainer lirik (MainWindow maupun Notch), tidak lagi melompatkan window.

### Music & Dashboard
- Fitur "Tampilkan lirik lebih awal" di Settings (Off / 0.3 s / 0.6 s / 1 s) diterapkan di MainWindow, tab Music Notch, dan compact bar.
- Riwayat Lagu digantikan Listening Dashboard:
  - Total mendengarkan (menit/jam), total diputar, jumlah lagu berbeda, dan Top 3 Lagu.
  - Rentang: Hari ini, Minggu ini, Bulan ini, dan Custom periode.
  - Top 3 Lagu menampilkan total waktu mendengarkan per lagu (tanpa jumlah pemutaran).
- Pelacakan durasi mendengarkan nyata (`listened_ms`) melalui migrasi database v5 dan worker SMTC; data lama di-backfill agar dashboard tidak kosong.

### Settings
- Tambahan pengaturan: Lebar compact (mode lirik) dan Tinggi expanded (tab Music).

## v0.1.1 — Stabilitas & Data Safety

### Perbaikan
- Error Boundary di MainWindow, per tab, dan Dynamic Notch — tidak ada lagi layar putih total saat terjadi error render; tersedia tombol Reload UI dan Salin error.
- Aksi pengguna yang gagal (to-do, catatan, shelf, timer, media, settings) kini menampilkan toast error yang jelas, bukan hanya `console.error`.
- Reminder to-do: status pemberitahuan disimpan di SQLite (migrasi v4) sehingga deadline yang sama tidak memicu notifikasi berulang setelah aplikasi restart.
- Backup database memakai nama human-readable: `aureo-backup-YYYYMMDD-HHMMSS.db`.
- Restore database dari daftar backup di Settings: validasi file SQLite, backup otomatis sebelum restore (`aureo-pre-restore-*.db`), lalu reload UI + Notch.
- Toggle "Mulai saat Windows menyala" disinkronkan dengan status autostart Windows yang sebenarnya saat Settings dibuka.
- Validasi global hotkey: format invalid atau konflik ditolak dengan pesan jelas, hotkey lama tetap aktif, dan input memakai tombol "Terapkan".
- Polish Dynamic Notch: konten tab expanded dapat di-scroll rapi saat daftar panjang atau tinggi expanded diperkecil.
- Cleanup warning Rust (`bool_or` tidak terpakai) dan memastikan event `focus-completed` kembali terkirim untuk toast, beep, dan auto-expand Notch.

### Teknis
- Migrasi database v4: kolom `todos.deadline_notified_for`.
- `windows 0.58` fitur `Win32_Foundation` dan `Win32_System_SystemInformation` untuk timestamp lokal backup.

## v0.1.0 — Rilis Pertama

### Fitur
- Dynamic Notch (compact/expanded, pin, animasi, multi-monitor, opacity, ukuran/posisi).
- Music Player via Windows SMTC + kontrol playback + album art + seek + riwayat.
- Lyrics sinkron (LRCLIB + cache SQLite + fallback `.lrc` lokal).
- Focus Timer (Pomodoro + countdown, akurat lintas background/sleep, statistik, notifikasi).
- To-do List (CRUD, prioritas, deadline, kategori, filter, reminder jatuh tempo).
- Shelf (drag-and-drop, pilih file/folder native, grup, label, buka file, indikator hilang).
- Calendar & Quick Notes.
- Settings (tema, geometri Notch, animasi, opacity, hotkey, startup, notifikasi, backup).
- System Tray + close-to-tray, startup Windows, global hotkey, native notifications.
- Overview: System Status (CPU/RAM/disk/uptime) + Update Checker.
- SQLite persisten dengan migrasi berversi (v1–v3) dan backup via `VACUUM INTO`.