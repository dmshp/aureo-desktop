import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Moon, Sun, Database, FolderDown, Check, Monitor, Bell } from "lucide-react";
import { useSettingsStore } from "../../stores/settingsStore";

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[var(--color-border)] last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{hint}</p>}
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
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="w-20 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2 py-1.5 text-sm font-mono outline-none focus:border-[var(--color-accent)]"
      />
      {suffix && <span className="text-xs text-[var(--color-text-tertiary)]">{suffix}</span>}
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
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

  useEffect(() => {
    invoke<string>("get_db_path").then(setDbPath).catch(() => {});
  }, []);

  const handleBackup = async () => {
    setBusy(true);
    setBackupPath(null);
    try {
      const p = await invoke<string>("backup_database");
      setBackupPath(p);
    } catch (e) {
      setBackupPath(`Gagal: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

    const handleTestNotif = async () => {
    try {
      await invoke("test_native_notification");
    } catch (e) {
      console.error("test notification failed:", e);
    }
  };

  const handleRepositionPrimary = async () => {
    try {
      await invoke("notch_reposition_primary");
    } catch (e) {
      console.error("reposition failed:", e);
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
      <p className="text-sm text-[var(--color-text-secondary)] mt-1">
        Semua pengaturan disimpan permanen di SQLite dan langsung diterapkan ke Main & Notch.
      </p>

      <section className="mt-6 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5">
        <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] pt-4 pb-2">
          Appearance
        </h3>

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

        <Row label="Animasi" hint="Matikan untuk mengurangi transisi di Notch">
          <Toggle
            checked={settings.animations_enabled}
            onChange={(v) => set("animations_enabled", v)}
          />
        </Row>
      </section>

      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5">
        <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] pt-4 pb-2">
          Dynamic Notch
        </h3>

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

        <Row label="Jarak dari atas" hint="Offset vertikal dari tepi atas monitor (px)">
          <NumberInput
            value={settings.notch_top_offset}
            min={0}
            max={120}
            suffix="px"
            onChange={(v) => set("notch_top_offset", v)}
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
          <span className="text-xs font-mono w-10 text-right">
            {settings.notch_opacity.toFixed(2)}
          </span>
        </Row>
      </section>

      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5">
        <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] pt-4 pb-2">
          Windows Integration (disiapkan)
        </h3>

        <Row label="Mulai saat Windows menyala" hint="Aktifkan agar Aureo otomatis berjalan saat login Windows">
          <Toggle
            checked={settings.startup_enabled}
            onChange={(v) => set("startup_enabled", v)}
          />
        </Row>

        <Row label="Notifikasi Windows" hint="Timer selesai, pengingat to-do">
          <Toggle
            checked={settings.notifications_enabled}
            onChange={(v) => set("notifications_enabled", v)}
          />
        </Row>

        <Row label="Global hotkey" hint="Toggle Notch dari mana saja">
          <input
            type="text"
            value={settings.hotkey_toggle_notch}
            onChange={(e) => set("hotkey_toggle_notch", e.target.value)}
            className="w-36 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2 py-1.5 text-xs font-mono outline-none focus:border-[var(--color-accent)]"
          />
        </Row>
                <Row label="Notifikasi Windows" hint="Tes notifikasi native Windows">
          <button
            onClick={handleTestNotif}
            className="flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1.5 text-xs transition-colors"
          >
            <Bell size={13} /> Tes Notifikasi
          </button>
        </Row>

        <Row label="Posisi multi-monitor" hint="Pusatkan Dynamic Notch ke monitor utama (DPI-aware)">
          <button
            onClick={handleRepositionPrimary}
            className="flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1.5 text-xs transition-colors"
          >
            <Monitor size={13} /> Pusatkan Notch
          </button>
        </Row>
      </section>

      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5">
        <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] pt-4 pb-2">
          Data & Backup
        </h3>

        <Row label="Lokasi database" hint={dbPath || "…"}>
          <Database size={16} className="text-[var(--color-text-tertiary)]" />
        </Row>

        <Row label="Backup database" hint="Salin aman seluruh data ke folder backup AppData">
          <button
            onClick={handleBackup}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition-colors"
          >
            <FolderDown size={13} />
            {busy ? "Membuat backup…" : "Buat Backup"}
          </button>
        </Row>

        {backupPath && (
          <div className="pb-4 text-xs font-mono break-all text-[var(--color-text-secondary)] flex items-start gap-1.5">
            <Check size={14} className="text-[var(--color-success)] shrink-0 mt-0.5" />
            <span>{backupPath}</span>
          </div>
        )}
      </section>
    </div>
  );
}