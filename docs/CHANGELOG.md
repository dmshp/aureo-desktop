
### 4. `CHANGELOG.md`

```markdown
# Changelog

## v0.1.6a — Lifecycle, Settings & Polish

### Window & Lifecycle
- Single-instance lock: menjalankan Aureo lagi saat sudah berjalan hanya memfokuskan MainWindow yang ada.
- Posisi MainWindow disimpan di SQLite dan dipulihkan saat start (dengan validasi masih di monitor aktif).
- Setting `Tutup ke tray` (default ON): saat OFF, tombol × keluar penuh dari aplikasi.
- Tab terakhir yang dibuka disimpan dan dipulihkan saat aplikasi dibuka kembali.

### Navigasi & UI
- Shortcut `Ctrl+1..7` untuk pindah tab di MainWindow; `Ctrl+W` menutup jendela (mengikuti mode `Tutup ke tray`).
- Sidebar menampilkan versi aplikasi di footer; indikator garis aksen pada item aktif.

### Dynamic Notch
- **Posisi horizontal** preset: Tengah / Kiri / Kanan (default Tengah).
- **Auto-hide saat aplikasi lain fullscreen** di monitor yang sama (deteksi via `SHQueryUserNotificationState`, polling 1,5 s).
- Radius sudut & lekukan atas docked dari v0.1.5 disinkronkan dengan alignment baru.

### Listening Dashboard
- Range **Semua** ditambahkan di samping Hari ini / Minggu ini / Bulan ini / Custom.

### Lirik
- Tombol cepat `−0.3s` / `+0.3s` di tab Music untuk mengubah offset lirik tanpa membuka Settings.

### Focus Timer
- Pilihan suara notifikasi sesi selesai: Beep / Chime / Senyap (setting `focus_sound`).

### NumberStepper
- Tekan-tahan pada tombol −/+ kini makin cepat setelah beberapa tick (akselerasi 70ms → 45ms → 25ms) dan berhenti otomatis di min/max.

### Tema
- Preset aksen warna: Indigo (default), Aurora, Ember, Emerald, Monochrome — memengaruhi tombol utama, tab aktif, ring timer, progress bar, dan highlight lirik; memiliki varian light mode.

### Teknis
- Dependency baru: `tauri-plugin-single-instance = "2"`.
- Fitur crate `windows` ditambah `Win32_UI_Shell` (deteksi fullscreen).
- `reminder::spawn_worker` kembali dipanggil di setup agar pengingat to-do jatuh tempo aktif (tanpa warning dead code).

## v0.1.5 — Visual Identity Aureo

### Tema & Logo
- Logo baru Aureo (`AØ`) diterapkan ke ikon aplikasi (taskbar, tray, installer via `tauri icon`), header/sidebar MainWindow, dan compact pill Dynamic Notch.
- Palet warna baru: Navy `#00105B`, Indigo `#6061B6`, Lavender `#C9B5E0`, Cream `#FCF9EC`.
- Tema dark: latar navy kebiruan, teks cream, sekunder lavender, aksen indigo.
- Tema light: latar cream, teks navy, border hangat, aksen tetap indigo; kontras teks tersier dinaikkan.
- `color-scheme` disinkronkan dengan tema agar kontrol native (date picker, select, scrollbar) mengikuti gelap/terang.
- Warna semantik diselaraskan: mode Focus (Fokus/Short/Long/Countdown), prioritas To-do (Rendah/Sedang/Tinggi).

### Dynamic Notch
- Border, inner highlight, dan shadow mengikuti palet baru; bayangan SVG pada mode docked ikut menyesuaikan dark/light.
- Tab bar expanded: tab aktif berlatar + border halus, hover tab non-aktif, ikon stroke lebih tegas saat aktif, tombol Pin menyala aksen saat dipakai.
- Equalizer compact bar: 5 bar dengan animasi lebih halus; tetap statis saat `Animasi` dimatikan.
- Compact bar: logo + `Aureo` rapi, jam `tabular-nums`; saat expanded menampilkan `Hari, Tanggal Bulan Tahun · Jam`.
- Mode lirik compact: cover ber-ring tipis + baris lirik aktif; nama & jam tersembunyi.
- Drag-over highlight: border/ring aksen + tint saat file ditarik di atas pill (mengambang maupun docked).
- Card di dalam tab Notch (Music/Focus/To-do/Shelf) memakai token border & latar tema baru.
- Toast compact disegarkan: ikon berwarna sesuai jenis, border & shadow panel konsisten.

### Settings Notch Baru
- **Radius sudut (`notch_corner_radius`)**: kelengkungan pojok Notch saat docked dan panel expanded (8–36 px).
- **Lekukan atas docked (`notch_docked_flare`)**: lebar lengkungan cekung kiri/kanan atas saat `Jarak dari atas` 0–2 px (0–24 px). Nilai `0` membuat tepi atas lurus tanpa cekungan. Padding samping window di Rust menyesuaikan otomatis.
- Input angka di Settings & Focus memakai `NumberStepper` kustom (−/+) menggantikan spinner native browser; tombol −/+ mendukung tekan-tahan untuk perubahan berulang, `↑`/`↓` keyboard, dan menghormati `min`/`max`.

### MainWindow & Jendela
- Titlebar Windows bawaan dihapus (`decorations: false`); header kustom Aureo menjadi area drag untuk memindahkan jendela.
- Tombol **Minimize** dan **Close** kustom bertema di kanan titlebar; close tetap menutup ke system tray.
- Window tidak dapat di-resize dan tidak memiliki tombol maximize (`resizable: false`, `maximizable: false`); tidak ada mode fullscreen.
- Navigasi diubah menjadi **sidebar vertikal** yang dapat di-scroll di kiri (Overview, Music, Focus, To-do, Shelf, Calendar, Settings), konten di kanan menggulir sendiri. Status singkat `ping · db` ditampilkan di bawah sidebar.
- Design system kecil di `globals.css`: `.aureo-card`, `.aureo-card-subtle`, `.aureo-input`, `.aureo-btn*`, `.aureo-icon-btn`, `.aureo-empty`, `.aureo-section-title`, `.aureo-page-enter`; fokus ring aksen; scrollbar & selection mengikuti tema.
- Komponen bersama `PageHeader` dan `EmptyState` untuk keseragaman judul, deskripsi, dan empty state di semua tab.
- Overview, Music, Focus, To-do, Shelf, Calendar, Settings dipoles memakai token tema & komponen di atas.
- Tab Music: Listening Dashboard, lyrics container internal scroll (`overflow-anchor: none`), offset lirik dihormati di semua tampilan lirik.

### Perbaikan kecil
- Auto-scroll lirik hanya menggulir kontainer lirik (tidak melompatkan window/panel).
- Transisi perpindahan tab MainWindow halus (`aureo-page-enter`).
- Native date input (`datetime-local`, `date`) mengikuti tema via `color-scheme`.

## v0.1.4 — Shelf Drag & Drop + Docked Notch

### Fitur Baru
- Drop file dari Explorer ke pill Dynamic Notch otomatis membuka Notch, pindah ke tab Shelf, dan menambahkan item ke Shelf; border menyala saat drag di atas pill.
- Drag-out dari Shelf: item dapat ditarik ke aplikasi lain (Explorer, browser untuk upload, WhatsApp, dll.) sebagai file nyata via native `DoDragDrop` (`drag = "2"`).
- Multi-select di MainWindow Shelf: klik single, `Ctrl+Click`/`Shift+Click` untuk multi; drag item terpilih menarik semua item terpilih.
- Drag-out juga tersedia di tab Shelf pada Dynamic Notch (single item).
- Mode docked Dynamic Notch: saat `Jarak dari atas` 0–2 px, Notch menempel ke tepi atas layar dengan sudut atas datar + lengkungan cekung kiri/kanan yang menyatu (single SVG path), sudut bawah membulat. Saat ≥ 3 px kembali sebagai kapsul mengambang.

### Perbaikan
- NotchWindow menangani drag-drop langsung; tab Shelf Notch tidak lagi punya listener sendiri.
- Container Notch memberi highlight border saat file drag berada di atas pill.

### Teknis
- Dependency baru: `drag = "2"`.
- Command baru: `shelf_start_drag(window, paths)`.
- Docking memakai padding samping 12 px di kiri/kanan pada window saat docked, sehingga bentuk visual tetap utuh.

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