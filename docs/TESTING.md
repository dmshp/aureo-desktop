# Testing & Release Checklist

## Otomatis

```powershell
npm run typecheck   # TypeScript, 0 error
npm run test:rust   # cargo test: parser LRC, versi, migrasi DB, durasi focus
npm run build       # build frontend production

## Manual QA — v0.1.1 Tambahan

### Error Boundary & Toast Error
- [ ] Error render di satu tab menampilkan kartu "Terjadi kesalahan tampilan" dengan tombol Reload UI, bukan layar putih.
- [ ] Aksi yang gagal (misal buka Shelf item yang file-nya sudah dihapus) menampilkan toast error yang jelas.

### Database Backup & Restore
- [ ] Nama file backup berformat `aureo-backup-YYYYMMDD-HHMMSS.db`.
- [ ] Restore dari daftar backup mengembalikan data ke kondisi backup dan memuat ulang Main + Notch.
- [ ] Sebelum restore, terbentuk file `aureo-pre-restore-*.db`.
- [ ] File `.db` palsu/rusak di folder backup ditolak dengan pesan jelas.
- [ ] Notch tidak crash setelah restore.

### Windows Integration
- [ ] Toggle startup saat Settings dibuka mengikuti status asli Task Manager (Startup Apps).
- [ ] Hotkey invalid ditolak dengan toast, hotkey lama tetap berfungsi.
- [ ] Hotkey valid baru (misal `Ctrl+Alt+N`) berhasil didaftarkan dan toggle Notch dari background.

### Reminder Persistence
- [ ] To-do dengan deadline lewat memicu toast + notifikasi Windows sekali.
- [ ] Restart aplikasi: deadline yang sama tidak memicu notifikasi lagi.
- [ ] Ubah deadline ke waktu lain yang sudah lewat → muncul notifikasi lagi satu kali.
- [ ] Hapus centang pada to-do yang overdue → reminder bisa terpicu lagi saat sudah lewat.

## Manual QA — v0.1.2 Tambahan

### Compact Bar & Mode Lirik
- [ ] Default compact bar hanya menampilkan `Aureo` dan jam; saat musik diputar muncul animasi equalizer di tengah.
- [ ] Toggle mode lirik di tab Music Notch: pill melebar, menampilkan cover + baris lirik aktif (fallback `Judul — Artis`).
- [ ] Saat mode lirik aktif dan ada media, nama `Aureo` dan jam tidak tampil di compact bar.
- [ ] Mode lirik aktif tanpa media (lagu berhenti) kembali ke compact bar biasa.
- [ ] Lebar compact mode lirik dan tinggi expanded Music dapat diubah dari Settings tanpa restart.

### Lirik & Auto-scroll
- [ ] Tab Music expanded menampilkan daftar lirik penuh, dapat di-scroll, baris aktif ter-highlight dan otomatis di tengah kontainer.
- [ ] Pergantian lirik tidak menggulir/ melompatkan window utama maupun panel Notch.
- [ ] Setting "Tampilkan lirik lebih awal" (0.3/0.6/1 s) mempercepat highlight baris aktif sesuai pilihan.

### Listening Dashboard
- [ ] Riwayat Lagu sudah tidak ada; digantikan Listening Dashboard.
- [ ] Total mendengarkan, total diputar, dan lagu berbeda tampil sesuai periode.
- [ ] Range Hari ini / Minggu ini / Bulan ini / Custom mengubah data sesuai rentang.
- [ ] Top 3 Lagu menampilkan total menit mendengarkan, tanpa angka `x` pemutaran.
- [ ] Data dashboard tetap tersimpan setelah restart aplikasi.

## Manual QA — v0.1.3 Tambahan

### Reminder & Notifikasi
- [ ] Deadline to-do lewat menampilkan format `21 Des 2026, 14:59` di toast dan notifikasi Windows.
- [ ] Tidak muncul huruf `T` mentah.

### Dynamic Notch & Shortcut
- [ ] Compact pill menampilkan `Aureo` kiri dan jam saja (`18.13`) di kanan, tanpa ikon panah.
- [ ] Saat expanded, kanan menampilkan tanggal lengkap + jam (`Senin, 21 Des 2026 · 18.13`).
- [ ] Mode lirik compact aktif: nama aplikasi dan jam/tanggal tersembunyi, diganti cover + baris lirik aktif.
- [ ] Animasi OFF → equalizer compact bar statis; Animasi ON → beranimasi.
- [ ] Notch expanded lalu klik aplikasi lain → mengecil (jika tidak di-pin); jika di-pin tetap terbuka.
- [ ] Saat Notch expanded: `Esc` mengecilkan, `Tab`/`Shift+Tab` pindah tab, `1–4` pilih tab langsung, `Space` di tab Music toggle play/pause.
- [ ] Shortcut tidak mengganggu saat kursor sedang berada di input (Quick add To-do/Shelf).

### Backup & Dashboard
- [ ] Tombol hapus backup di Settings menghapus file dari daftar dan folder (dengan konfirmasi).
- [ ] Listening Dashboard → Custom: isi `Dari` > `Sampai` → muncul indikator "Tanggal ditukar otomatis" dan data tetap tampil benar.
- [ ] Putar lagu lalu tutup aplikasi via tray *Keluar* → buka lagi, total mendengarkan tetap bertambah sesuai waktu dengar.

## Manual QA — v0.1.4 Tambahan

### Drag & Drop Shelf
- [ ] Tarik file dari Explorer ke pill Notch → Notch otomatis expand, pindah ke tab Shelf, file masuk ke Shelf.
- [ ] Border Notch menyala saat drag berada di atas pill dan kembali normal setelah drop/leave.
- [ ] Di MainWindow tab Shelf, drag satu item ke browser/WhatsApp/Explorer → file ter-drop sebagai file nyata.
- [ ] `Ctrl+Click` beberapa item (terlihat highlight), lalu drag salah satu → semua item terpilih ikut ter-drag.
- [ ] Klik biasa pada item memilih single; tombol Buka/Edit/Hapus tetap berfungsi.
- [ ] Di Notch expanded tab Shelf, drag satu item keluar ke browser/Explorer → bekerja.
- [ ] Restart aplikasi → item Shelf dan grup tetap tersimpan.

## Manual QA — v0.1.5 Tambahan

### Tema & Logo
- [ ] Ikon taskbar/tray/installer memakai logo Aureo baru.
- [ ] Sidebar & titlebar menampilkan logo + judul `Aureo`.
- [ ] Compact pill menampilkan logo kecil + `Aureo`; jam di kanan `tabular-nums`.
- [ ] Dark mode: latar navy gelap, teks cream, sekunder lavender, aksen indigo.
- [ ] Light mode: latar cream, teks navy, kontras nyaman di semua tab.
- [ ] Kontrol native (date picker, select, scrollbar) mengikuti tema gelap/terang.

### Titlebar & Jendela
- [ ] Titlebar Windows bawaan hilang; hanya titlebar kustom Aureo.
- [ ] Klik-tahan titlebar memindahkan jendela; klik tombol di titlebar tidak memicu drag.
- [ ] Tombol `−` minimize ke taskbar; tombol `×` menutup jendela ke tray (Notch tetap tampil).
- [ ] Tidak ada tombol maximize; jendela tidak bisa di-resize atau fullscreen.

### Sidebar
- [ ] Sidebar kiri menampilkan Overview, Music, Focus, To-do, Shelf, Calendar, Settings — semua terlihat.
- [ ] Sidebar dapat di-scroll bila menu bertambah; konten kanan menggulir sendiri tanpa menggeser sidebar.
- [ ] Tab aktif tersorot; pindah tab memperbarui highlight dan konten dengan transisi halus.
- [ ] Status `ping · db` tampil di bawah sidebar.

### Dynamic Notch
- [ ] Tab aktif di expanded Notch memiliki latar + border; hover tab non-aktif halus; ikon Pin menyala saat aktif.
- [ ] Equalizer compact bar 5 bar; berhenti beranimasi saat `Animasi` OFF.
- [ ] Expanded menampilkan `Hari, Tanggal Bulan Tahun · Jam`; compact hanya jam.
- [ ] Mode lirik compact: cover ber-ring + lirik aktif; nama/jam tersembunyi.
- [ ] Drag file ke pill Notch: border/ring aksen + tint muncul, baik mengambang maupun docked.
- [ ] Docked mode: bayangan SVG mengikuti tema.
- [ ] Radius sudut (Settings) mengubah pojok docked dan panel expanded.
- [ ] Lekukan atas (docked) mengubah lebar cekungan kiri/kanan; nilai 0 membuat tepi atas lurus tanpa cekungan; posisi tengah Notch tetap.
- [ ] Kedua pengaturan bertahan setelah restart aplikasi.

### Stepper & MainWindow Polish
- [ ] Input angka di Settings dan Focus memakai stepper −/+ bertema; spinner putih native hilang.
- [ ] Stepper: klik sekali 1 langkah; tekan-tahan −/+ berulang cepat setelah ~0,45 detik dan berhenti di min/max; `↑`/`↓` keyboard bekerja; disabled saat timer Focus berjalan.
- [ ] Semua tombol (primary/secondary/ghost/danger), input, select, checkbox, textarea, icon button konsisten dan punya focus ring aksen.
- [ ] Empty state di To-do, Shelf, Music (Top 3), Focus (riwayat) tampil seragam.

## Manual QA — v0.1.6 Tambahan

### Lifecycle & Window
- [ ] Buka Aureo dua kali → instance kedua tidak terbuka; MainWindow yang ada naik ke depan.
- [ ] Geser MainWindow lalu tutup & buka lagi → posisi diingat; jika monitor dicabut, jatuh ke tengah.
- [ ] `Tutup ke tray` OFF → tombol × keluar penuh (tray + Notch hilang). ON → ke tray.
- [ ] Tab terakhir (mis. Music) diingat setelah restart.

### Navigasi
- [ ] `Ctrl+1..7` pindah tab; `Ctrl+W` menutup (mengikuti mode close). Di input tidak memicu.
- [ ] Footer sidebar menampilkan versi aplikasi + `ping · db`.
- [ ] Item sidebar aktif memiliki garis aksen kiri.

### Dynamic Notch
- [ ] `Posisi horizontal` Kiri/Tengah/Kanan menggeser Notch (docked & mengambang).
- [ ] `Sembunyikan saat aplikasi lain fullscreen` ON → Notch hilang saat ada video fullscreen di monitor, muncul lagi saat keluar.
- [ ] Toggle OFF → Notch tidak pernah auto-hide.

### Music & Focus
- [ ] Listening Dashboard range **Semua** menghitung seluruh riwayat.
- [ ] Tombol cepat `−0.3s` / `+0.3s` di tab Music mengubah offset lirik dan persist setelah restart.
- [ ] Suara Focus (Beep / Chime / Senyap) diterapkan saat sesi selesai; Senyap = tidak ada bunyi.
- [ ] Reminder to-do masih memicu toast + notifikasi Windows (format `21 Des 2026, 14:59`) dan tidak dobel setelah restart.

### Tema & Stepper
- [ ] Aksen warna Indigo/Aurora/Ember/Emerald/Mono mengubah tombol, tab aktif, ring timer, progress, highlight lirik; light mode tetap kontras.
- [ ] Stepper −/+: setelah beberapa tick, kecepatan naik; berhenti di min/max.