# Rencana Integrasi AI — Aureo

Dokumen ini menjadi acuan tetap untuk penambahan fitur AI pada Aureo mulai v0.2.0.
Semua keputusan arsitektur, privasi, dan urutan versi dicatat di sini agar
pengembangan tetap konsisten dan tidak mengubah fondasi yang sudah stabil.

Status: draft v1 · Terakhir diperbarui: 2026

---

## 1. Visi

Aureo adalah aplikasi desktop Windows bergaya Dynamic Notch untuk produktivitas
harian. AI di Aureo **bukan** chatbot yang ditempel di samping aplikasi, melainkan
lapisan yang membuat fitur yang sudah ada — to-do, kalender, catatan, focus timer,
musik, shelf — lebih pintar dan lebih cepat dipakai.

Dua fitur utama yang menjadi identitas AI Aureo:

1. **Aureo Chat** — panel chat kecil dan kontekstual untuk meminta AI membuat
   to-do, pengingat kalender, catatan, memulai timer, dan lain-lain.
2. **Tanya Aureo** — pilih teks (di dalam Aureo atau di aplikasi lain via hotkey),
   lalu minta AI menjelaskan, meringkas, menerjemahkan, atau mengubahnya menjadi
   to-do/catatan.

AI hadir di beberapa titik (Notch, MainWindow, Quick Notes, tray), tetapi selalu
sebagai **lapisan tipis di atas modul yang sudah ada**, bukan halaman baru yang
mendominasi.

---

## 2. Prinsip Arsitektur

1. **Provider-agnostic.**
   Satu antarmuka internal `AiProvider` di Rust, dengan beberapa implementasi:
   - OpenAI-compatible (OpenAI, OpenRouter, Groq, Together, dll.)
   - Anthropic
   - Ollama (lokal)
   - None (AI nonaktif)

2. **BYOK (Bring Your Own Key) sebagai default.**
   Aureo tidak menyimpan API key di server sendiri. Pengguna memasukkan key-nya
   sendiri. Untuk provider lokal (Ollama), tidak perlu key.

3. **AI opsional total.**
   Semua fitur inti tetap jalan tanpa AI. Jika provider belum dikonfigurasi,
   UI AI menampilkan state "belum aktif" dengan panduan singkat.

4. **Privasi eksplisit.**
   Setiap aksi yang mengirim data ke cloud harus:
   - Jelas apa yang dikirim.
   - Jelas ke mana dikirim.
   - Bisa dimatikan per fitur.
   - Tidak pernah mengirim otomatis tanpa aksi pengguna.

5. **Offline-first untuk tugas yang bisa lokal.**
   Embedding, pencarian semantik, klasifikasi ringan — jalankan lokal bila
   memungkinkan. Cloud hanya untuk tugas yang butuh model besar.

6. **Kontekstual, bukan generik.**
   AI di Aureo harus tahu konteks lokal: to-do aktif, timer berjalan, lagu
   yang diputar, catatan hari ini — tetapi konteks dibatasi dan dikontrol
   pengguna.

7. **Aksi nyata, bukan hanya jawaban.**
   AI memanggil command Tauri yang sudah ada lewat tool calling, bukan akses
   langsung ke database. Setiap aksi yang mengubah data ditampilkan sebagai
   kartu konfirmasi atau bisa di-undo.

8. **Degradasi yang jelas.**
   Jika provider down, key habis, atau internet mati, fitur inti tetap jalan.
   UI AI menampilkan pesan jelas, bukan error mentah.

---

## 3. Dua Fitur Utama

### 3.1 Aureo Chat

**Bentuk UI**
- Panel slide-over / popover di MainWindow (bukan halaman penuh).
- Panel kecil di Dynamic Notch saat expanded (tab khusus atau tombol chat).
- Bisa dibuka dari: ikon header, command cepat di Notch, tray menu, hotkey.

**Kemampuan awal (v0.3.0)**
- Menjawab pertanyaan berbasis konteks lokal.
- Membuat to-do, pengingat kalender, catatan, memulai timer.
- Meringkas to-do hari ini, catatan minggu ini, statistik fokus.

**Konteks yang boleh dikirim (dapat di-toggle)**
- Daftar to-do aktif (judul, deadline, prioritas, kategori) — tanpa riwayat selesai.
- Deadline dan event kalender mendatang.
- Status focus timer (mode, sisa waktu, siklus).
- Judul & artis lagu yang diputar (opsional, tanpa lirik penuh).
- Catatan hari ini (opsional).

**Indikator konteks**
Setiap panel chat menampilkan baris:
`Konteks: To-do, Kalender, Timer · [ubah]`
Pengguna bisa melihat dan mematikan per bagian.

**Aksi nyata via tool calling**
Daftar tool awal yang dipetakan ke command Tauri yang sudah ada:
- `todo_create`, `todo_update`, `todo_delete`, `todo_toggle`
- `notes_create`, `notes_update`, `notes_delete`
- `focus_start`, `focus_set_mode`, `focus_pause`, `focus_reset`
- `todo_categories_list`, `todo_category_create`
- `navigate-tab` (buka tab di MainWindow)

Setiap aksi:
- Ditampilkan sebagai kartu konfirmasi (default) atau langsung dijalankan dengan
  undo di toast (jika pengguna menyalakan "Mode cepat").
- Dicatat di log kecil ("Aureo menambahkan 1 to-do") agar transparan.

**Persona**
- Nama: **Aureo**.
- Gaya: ringkas, membantu, tidak bertele-tele.
- Bahasa: Indonesia default, English opsional.
- Sadar konteks, tidak mengarang data yang tidak ada.
- Jika provider belum aktif, tampilkan panduan singkat "Aktifkan AI di Settings → AI".

### 3.2 Tanya Aureo (seleksi teks)

**Dua jalur implementasi**

**A. Di dalam aplikasi Aureo (v0.3.0)**
- Pengguna memilih teks di Quick Notes, deskripsi To-do, Calendar notes,
  panel Lyrics, atau Notch.
- Klik kanan → menu konteks kustom "Tanya Aureo".
- Implementasi: `contextmenu` event di React + `window.getSelection()`.
- Jawaban muncul di panel chat kecil atau popover dekat seleksi.
- Risiko rendah, langsung berguna.

**B. Di aplikasi lain (v0.4.0)**
- Pengguna memilih teks di Chrome/Word/PDF/dll., lalu menekan global hotkey
  (misal `Ctrl+Alt+A`).
- Aureo mengambil teks terpilih via clipboard (simulasi `Ctrl+C`), menampilkan
  overlay kecil di dekat kursor atau di Notch.
- Tidak memodifikasi menu konteks sistem, tidak butuh COM shell extension.
- Alternatif ini jauh lebih aman daripada shell extension COM.

**Shell extension COM (menu konteks global Windows)**
- Ditunda ke v0.5.0+ dan dievaluasi terpisah.
- Butuh DLL COM, registrasi, installer yang mendaftarkan, dan berisiko
  peringatan SmartScreen.
- Hanya dipertimbangkan jika benar-benar diperlukan dan ada sertifikat signing.

**UX Tanya Aureo**
- Overlay menampilkan:
  - Teks terpilih (ringkas, bisa diedit).
  - Pilihan cepat: **Jelaskan**, **Ringkas**, **Terjemahkan**, **Buat to-do**,
    **Simpan ke catatan**, **Tanya bebas**.
- Jawaban streaming atau final (streaming opsional di v0.3.x).
- Tombol aksi: **Salin**, **Simpan ke Quick Notes**, **Buat To-do**,
  **Buat pengingat tanggal**.

**Privasi**
- Teks tidak pernah dikirim otomatis.
- Pratinjau teks yang akan dikirim ditampilkan.
- Peringatan jika terdeteksi pola seperti password/token (heuristik sederhana).
- Riwayat "Tanya Aureo" bisa dimatikan / tidak disimpan.

---

## 4. Arsitektur Teknis

### 4.1 Backend Rust (`src-tauri/src/ai/`)

Modul baru yang direncanakan:

| Modul | Tanggung jawab |
|---|---|
| `ai/mod.rs` | Inisialisasi, registrasi command, state bersama. |
| `ai/provider.rs` | Trait `AiProvider` + implementasi: `OpenAiCompat`, `Anthropic`, `Ollama`, `None`. |
| `ai/credentials.rs` | Penyimpanan API key aman (Windows Credential Manager via `keyring` atau DPAPI). |
| `ai/chat.rs` | Command `ai_chat` (menerima pesan + konteks opsional), streaming opsional. |
| `ai/tools.rs` | Definisi tool, skema parameter, dispatch ke command Tauri yang ada. |
| `ai/context.rs` | Pengumpulan konteks lokal (to-do, kalender, timer, lagu, catatan) dengan batas dan toggle. |
| `ai/history.rs` | Riwayat chat opsional (default tidak disimpan). |
| `ai/settings.rs` | Pengaturan AI di tabel `settings` SQLite. |

### 4.2 Skema Pengaturan AI (di tabel `settings`)

Key yang direncanakan:

- `ai_enabled` (bool)
- `ai_provider` (`none` | `openai_compat` | `anthropic` | `ollama`)
- `ai_base_url` (string, untuk openai_compat/ollama)
- `ai_model` (string)
- `ai_confirm_actions` (bool, default true)
- `ai_context_todos` (bool)
- `ai_context_calendar` (bool)
- `ai_context_timer` (bool)
- `ai_context_music` (bool)
- `ai_context_notes` (bool)
- `ai_history_enabled` (bool, default false)
- `ai_hotkey_ask` (string, default `Ctrl+Alt+A`)
- `ai_language` (`id` | `en`)

API key **tidak** disimpan di tabel `settings`. Disimpan di Windows Credential
Manager via `keyring` crate, atau minimal dienkripsi DPAPI.

### 4.3 Command Tauri baru

- `ai_get_config` — baca konfigurasi AI (tanpa API key mentah).
- `ai_set_config` — simpan konfigurasi; API key ditangani terpisah.
- `ai_set_api_key(provider, key)` — simpan key aman.
- `ai_test_connection` — tes koneksi ke provider.
- `ai_chat(messages, context_options)` — kirim pesan, terima jawaban.
- `ai_chat_stream` — versi streaming (opsional, v0.3.x).
- `ai_ask_selection(text, action)` — untuk fitur Tanya Aureo.
- `ai_list_tools` — daftar tool yang tersedia (debug/transparansi).
- `ai_clear_history` — hapus riwayat chat.

### 4.4 Tool calling

Trait `AiTool` dengan metode:
- `name()`, `description()`, `parameters_schema()`
- `execute(args) -> Result<ToolResult, String>`

Dispatch ke command Tauri yang sudah ada. Contoh skema:

```json
{
  "name": "todo_create",
  "description": "Buat to-do baru",
  "parameters": {
    "type": "object",
    "properties": {
      "title": { "type": "string" },
      "deadline": { "type": "string", "description": "ISO datetime lokal" },
      "priority": { "type": "integer", "minimum": 0, "maximum": 2 },
      "category_id": { "type": ["integer", "null"] }
    },
    "required": ["title"]
  }
}