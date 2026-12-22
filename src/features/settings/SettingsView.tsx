import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Moon,
  Sun,
  Database,
  FolderDown,
  Check,
  Bell,
  Monitor,
  RotateCcw,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useSettingsStore } from "../../stores/settingsStore";
import { reportError } from "../../lib/errors";
import { useToastStore } from "../../stores/toastStore";
import NumberStepper from "../../components/NumberStepper";

interface BackupInfo {
  name: string;
  path: string;
  size_bytes: number;
  modified_ms: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDate(ms: number): string {
  if (!ms) return "-";
  return new Date(ms).toLocaleString("id-ID");
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[var(--color-border)] last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && (
          <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{hint}</p>
        )}
      </div>
      <div className="shrink-0 flex items-center gap-2">{children}</div>
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <NumberStepper
      value={value}
      min={min}
      max={max}
      step={step}
      suffix={suffix}
      onChange={onChange}
    />
  );
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 h-6 w-11 items-center rounded-full border-0 p-0 cursor-pointer transition-colors ${
        checked ? "bg-[var(--color-accent)]" : "bg-[var(--color-border-strong)]"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function SettingsView() {
  const { settings, set } = useSettingsStore();

  const [dbPath, setDbPath] = useState<string>("");
  const [backupPath, setBackupPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [confirmRestorePath, setConfirmRestorePath] = useState<string | null>(null);
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [hotkeyDraft, setHotkeyDraft] = useState(settings.hotkey_toggle_notch);
  const [hotkeyApplying, setHotkeyApplying] = useState(false);

  const loadBackups = async () => {
    setBackupsLoading(true);
    try {
      const list = await invoke<BackupInfo[]>("list_backups");
      setBackups(list);
    } catch (e) {
      reportError("Gagal memuat daftar backup", e);
    } finally {
      setBackupsLoading(false);
    }
  };

  useEffect(() => {
    invoke<string>("get_db_path").then(setDbPath).catch(() => {});
    loadBackups();

    (async () => {
      try {
        const osEnabled = await invoke<boolean>("get_autostart_status");
        const current = useSettingsStore.getState().settings.startup_enabled;
        if (osEnabled !== current) {
          await set("startup_enabled", osEnabled);
        }
      } catch (e) {
        console.error("sync autostart failed:", e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setHotkeyDraft(settings.hotkey_toggle_notch);
  }, [settings.hotkey_toggle_notch]);

  const handleBackup = async () => {
    setBusy(true);
    setBackupPath(null);
    try {
      const p = await invoke<string>("backup_database");
      setBackupPath(p);
      await loadBackups();
    } catch (e) {
      reportError("Gagal membuat backup", e);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (path: string) => {
    setRestoring(true);
    try {
      await invoke<string>("restore_database", { path });
      setConfirmRestorePath(null);
      useToastStore.getState().push({
        title: "Database dipulihkan",
        message: "Memuat ulang tampilan…",
        kind: "success",
      });
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      reportError("Gagal memulihkan database", e);
    } finally {
      setRestoring(false);
    }
  };

  const handleDeleteBackup = async (path: string) => {
    try {
      await invoke("delete_backup", { path });
      setConfirmDeletePath(null);
      await loadBackups();
      useToastStore.getState().push({
        title: "Backup dihapus",
        kind: "success",
      });
    } catch (e) {
      reportError("Gagal menghapus backup", e);
    }
  };

  const handleApplyHotkey = async () => {
    const clean = hotkeyDraft.trim();
    if (!clean) {
      setHotkeyDraft(settings.hotkey_toggle_notch);
      return;
    }
    setHotkeyApplying(true);
    try {
      await set("hotkey_toggle_notch", clean);
    } finally {
      setHotkeyApplying(false);
      const latest = useSettingsStore.getState().settings.hotkey_toggle_notch;
      setHotkeyDraft(latest);
    }
  };

  const handleTestNotif = async () => {
    try {
      await invoke("test_native_notification");
    } catch (e) {
      reportError("Gagal mengirim notifikasi tes", e);
    }
  };

  const handleRepositionPrimary = async () => {
    try {
      await invoke("notch_reposition_primary");
    } catch (e) {
      reportError("Gagal memusatkan Notch", e);
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
      <p className="text-sm text-[var(--color-text-secondary)] mt-1">
        Semua pengaturan disimpan permanen di SQLite dan langsung diterapkan ke Main &amp; Notch.
      </p>

      <section className="mt-6 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Appearance</h3>

        <Row label="Tema" hint="Dark atau Light, sinkron di Main window dan Dynamic Notch">
          <div className="flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            <button
              onClick={() => set("theme", "dark")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs ${
                settings.theme === "dark"
                  ? "bg-[var(--color-accent)] text-white"
                  : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
              }`}
            >
              <Moon size={13} /> Dark
            </button>
            <button
              onClick={() => set("theme", "light")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs ${
                settings.theme === "light"
                  ? "bg-[var(--color-accent)] text-white"
                  : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
              }`}
            >
              <Sun size={13} /> Light
            </button>
          </div>
        </Row>

                <Row label="Aksen warna" hint="Warna utama untuk tombol, tab aktif, ring timer, dan progress">
          <div className="flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            {(
              [
                { value: "indigo", label: "Indigo" },
                { value: "aurora", label: "Aurora" },
                { value: "ember", label: "Ember" },
                { value: "emerald", label: "Emerald" },
                { value: "monochrome", label: "Mono" },
              ] as const
            ).map((a) => (
              <button
                key={a.value}
                onClick={() => set("theme_accent", a.value)}
                className={`px-2.5 py-1.5 text-xs ${
                  settings.theme_accent === a.value
                    ? "bg-[var(--color-accent)] text-white"
                    : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </Row>

        <Row label="Animasi" hint="Matikan untuk mengurangi transisi di Notch">
          <Toggle
            checked={settings.animations_enabled}
            onChange={(v) => set("animations_enabled", v)}
          />
        </Row>
      </section>

      <section className="mt-4 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Dynamic Notch</h3>

        <Row label="Pin" hint="Saat aktif, Notch tidak mengecil ketika kursor keluar">
          <Toggle
            checked={settings.notch_pinned}
            onChange={(v) => set("notch_pinned", v)}
          />
        </Row>

        <Row label="Ukuran compact" hint="Lebar × tinggi pill tertutup">
          <NumberInput
            value={settings.notch_compact_width}
            min={180}
            max={480}
            suffix="w"
            onChange={(v) => set("notch_compact_width", v)}
          />
          <NumberInput
            value={settings.notch_compact_height}
            min={32}
            max={80}
            suffix="h"
            onChange={(v) => set("notch_compact_height", v)}
          />
        </Row>

        <Row label="Ukuran expanded" hint="Lebar × tinggi panel saat terbuka">
          <NumberInput
            value={settings.notch_expanded_width}
            min={320}
            max={760}
            suffix="w"
            onChange={(v) => set("notch_expanded_width", v)}
          />
          <NumberInput
            value={settings.notch_expanded_height}
            min={140}
            max={520}
            suffix="h"
            onChange={(v) => set("notch_expanded_height", v)}
          />
        </Row>

        <Row
          label="Lebar compact (mode lirik)"
          hint="Lebar pill Notch saat mode lirik aktif di compact bar"
        >
          <NumberInput
            value={settings.notch_compact_lyrics_width}
            min={320}
            max={560}
            suffix="w"
            onChange={(v) => set("notch_compact_lyrics_width", v)}
          />
        </Row>

        <Row
          label="Tinggi expanded (tab Music)"
          hint="Tinggi panel saat tab Music menampilkan lirik penuh"
        >
          <NumberInput
            value={settings.notch_lyrics_height}
            min={240}
            max={560}
            suffix="h"
            onChange={(v) => set("notch_lyrics_height", v)}
          />
        </Row>

        <Row
          label="Jarak dari atas"
          hint="Offset vertikal dari tepi atas monitor (px). Nilai 0–2 px membuat Notch menempel dan menyatu dengan frame atas"
        >
          <NumberInput
            value={settings.notch_top_offset}
            min={0}
            max={120}
            suffix="px"
            onChange={(v) => set("notch_top_offset", v)}
          />
        </Row>
                <Row label="Posisi horizontal" hint="Sejajar tengah, kiri, atau kanan monitor aktif">
          <div className="flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            {(
              [
                { value: "center", label: "Tengah" },
                { value: "left", label: "Kiri" },
                { value: "right", label: "Kanan" },
              ] as const
            ).map((a) => (
              <button
                key={a.value}
                onClick={() => set("notch_horizontal_align", a.value)}
                className={`px-3 py-1.5 text-xs ${
                  settings.notch_horizontal_align === a.value
                    ? "bg-[var(--color-accent)] text-white"
                    : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </Row>

        <Row
          label="Sembunyikan saat aplikasi lain fullscreen"
          hint="Notch otomatis hilang ketika ada aplikasi fullscreen di monitor yang sama"
        >
          <Toggle
            checked={settings.notch_auto_hide_fullscreen}
            onChange={(v) => set("notch_auto_hide_fullscreen", v)}
          />
        </Row>
        <Row
          label="Radius sudut"
          hint="Kelengkungan pojok Notch saat docked dan panel expanded (px)"
        >
          <NumberInput
            value={settings.notch_corner_radius}
            min={8}
            max={36}
            suffix="px"
            onChange={(v) => set("notch_corner_radius", v)}
          />
        </Row>

        <Row
          label="Lekukan atas (docked)"
          hint="Lebar lengkungan cekung kiri/kanan atas saat Notch menempel di tepi atas. 0 = lurus tanpa lekukan"
        >
          <NumberInput
            value={settings.notch_docked_flare}
            min={0}
            max={24}
            suffix="px"
            onChange={(v) => set("notch_docked_flare", v)}
          />
        </Row>

        <Row label="Opacity" hint="Transparansi latar Notch (0.75 – 1.0)">
          <input
            type="range"
            min={0.75}
            max={1}
            step={0.01}
            value={settings.notch_opacity}
            onChange={(e) => set("notch_opacity", Number(e.target.value))}
            className="w-32 accent-[var(--color-accent)]"
          />
          <span className="text-xs font-mono w-10 text-right tabular-nums">
            {settings.notch_opacity.toFixed(2)}
          </span>
        </Row>
      </section>

      <section className="mt-4 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Music &amp; Lyrics</h3>

        <div className="py-3">
          <p className="text-sm font-medium">Tampilkan lirik lebih awal</p>
          <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
            Membantu saat lirik terasa agak terlambat dari musiknya
          </p>

          <div className="mt-3 flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            {[
              { value: 0, label: "Off" },
              { value: 300, label: "0.3 s" },
              { value: 600, label: "0.6 s" },
              { value: 1000, label: "1 s" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => set("lyrics_offset_ms", opt.value)}
                className={`flex-1 px-3 py-1.5 text-xs transition-colors ${
                  settings.lyrics_offset_ms === opt.value
                    ? "bg-[var(--color-accent)] text-white"
                    : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

            <section className="mt-4 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Focus Timer</h3>
        <div className="py-3">
          <p className="text-sm font-medium">Suara notifikasi sesi selesai</p>
          <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
            Hanya berlaku bila Notifikasi Windows aktif
          </p>
          <div className="mt-3 flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            {(
              [
                { value: "beep", label: "Beep" },
                { value: "chime", label: "Chime" },
                { value: "silent", label: "Senyap" },
              ] as const
            ).map((s) => (
              <button
                key={s.value}
                onClick={() => set("focus_sound", s.value)}
                className={`flex-1 px-3 py-1.5 text-xs ${
                  settings.focus_sound === s.value
                    ? "bg-[var(--color-accent)] text-white"
                    : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-4 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Windows Integration</h3>

        <Row
          label="Mulai saat Windows menyala"
          hint="Aktifkan agar Aureo otomatis berjalan saat login Windows"
        >
          <Toggle
            checked={settings.startup_enabled}
            onChange={(v) => set("startup_enabled", v)}
          />
        </Row>


        <Row
          label="Tutup ke tray"
          hint="Aktif: tombol × menyembunyikan ke tray. Mati: tombol × keluar dari aplikasi"
        >
          <Toggle
            checked={settings.close_to_tray}
            onChange={(v) => set("close_to_tray", v)}
          />
        </Row>

        <Row label="Notifikasi Windows" hint="Timer selesai, pengingat to-do">
          <Toggle
            checked={settings.notifications_enabled}
            onChange={(v) => set("notifications_enabled", v)}
          />
        </Row>

        <Row
          label="Global hotkey"
          hint="Toggle Notch dari mana saja. Contoh: Alt+Space, Ctrl+Alt+N"
        >
          <input
            type="text"
            value={hotkeyDraft}
            onChange={(e) => setHotkeyDraft(e.target.value)}
            placeholder="Alt+Space"
            className="aureo-input w-36 font-mono text-xs py-1"
          />
          <button
            type="button"
            onClick={handleApplyHotkey}
            disabled={
              hotkeyApplying ||
              !hotkeyDraft.trim() ||
              hotkeyDraft.trim() === settings.hotkey_toggle_notch
            }
            className="aureo-btn aureo-btn-primary py-1.5"
          >
            {hotkeyApplying ? "…" : "Terapkan"}
          </button>
        </Row>

        <Row label="Tes notifikasi Windows" hint="Kirim notifikasi native untuk verifikasi">
          <button onClick={handleTestNotif} className="aureo-btn aureo-btn-secondary">
            <Bell size={13} /> Tes Notifikasi
          </button>
        </Row>

        <Row
          label="Posisi multi-monitor"
          hint="Pusatkan Dynamic Notch ke monitor utama (DPI-aware)"
        >
          <button
            onClick={handleRepositionPrimary}
            className="aureo-btn aureo-btn-secondary"
          >
            <Monitor size={13} /> Pusatkan Notch
          </button>
        </Row>
      </section>

      <section className="mt-4 aureo-card px-5">
        <h3 className="aureo-section-title pt-4 pb-2">Data &amp; Backup</h3>

        <Row label="Lokasi database" hint={dbPath || "…"}>
          <Database size={16} className="text-[var(--color-text-tertiary)]" />
        </Row>

        <Row
          label="Backup database"
          hint="Salin aman seluruh data ke folder backup AppData"
        >
          <button
            onClick={handleBackup}
            disabled={busy}
            className="aureo-btn aureo-btn-primary"
          >
            <FolderDown size={13} />
            {busy ? "Membuat backup…" : "Buat Backup"}
          </button>
        </Row>

        {backupPath && (
          <div className="pb-3 text-xs font-mono break-all text-[var(--color-text-secondary)] flex items-start gap-1.5">
            <Check size={14} className="text-[var(--color-success)] shrink-0 mt-0.5" />
            <span>{backupPath}</span>
          </div>
        )}

        <div className="py-3 border-t border-[var(--color-border)]">
          <div className="flex items-center justify-between mb-2">
            <p className="aureo-section-title">Daftar Backup</p>
            <button
              type="button"
              onClick={loadBackups}
              className="aureo-btn aureo-btn-secondary py-1"
            >
              <RefreshCw size={11} className={backupsLoading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {!backupsLoading && backups.length === 0 && (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Belum ada file backup di folder backups.
            </p>
          )}

          {backupsLoading && backups.length === 0 && (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Memuat daftar backup…
            </p>
          )}

          <div className="space-y-1.5">
            {backups.map((b) => (
              <div
                key={b.path}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-mono truncate" title={b.name}>
                    {b.name}
                  </p>
                  <p className="text-[10px] text-[var(--color-text-tertiary)]">
                    {formatDate(b.modified_ms)} · {formatSize(b.size_bytes)}
                  </p>
                </div>

                {confirmRestorePath === b.path ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(b.path)}
                      disabled={restoring}
                      className="aureo-btn aureo-btn-danger py-1"
                    >
                      {restoring ? "Memulihkan…" : "Ya, restore"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestorePath(null)}
                      className="aureo-btn aureo-btn-secondary py-1"
                    >
                      Batal
                    </button>
                  </div>
                ) : confirmDeletePath === b.path ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDeleteBackup(b.path)}
                      className="aureo-btn aureo-btn-danger py-1"
                    >
                      Ya, hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePath(null)}
                      className="aureo-btn aureo-btn-secondary py-1"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmRestorePath(b.path)}
                      disabled={restoring}
                      className="aureo-btn aureo-btn-secondary py-1"
                    >
                      <RotateCcw size={12} /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePath(b.path)}
                      className="aureo-icon-btn aureo-icon-btn-danger"
                      title="Hapus file backup"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[var(--color-text-tertiary)] mt-2">
            Restore akan membuat backup otomatis kondisi saat ini terlebih dahulu, lalu memuat ulang tampilan.
          </p>
        </div>
      </section>
    </div>
  );
}