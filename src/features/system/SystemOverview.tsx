import { useEffect, useState } from "react";
import {
  Cpu,
  HardDrive,
  RefreshCw,
  DownloadCloud,
  Clock,
  Monitor,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  checkUpdate,
  getAppVersion,
  systemGetStatus,
  type SystemStatus,
  type UpdateCheckResult,
} from "../../lib/system";
import { useSettingsStore } from "../../stores/settingsStore";

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}h ${h}j ${m}m`;
  if (h > 0) return `${h}j ${m}m`;
  return `${m} menit`;
}

export default function SystemOverview() {
  const [now, setNow] = useState(new Date());
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const { settings, set } = useSettingsStore();
  const [currentVersion, setCurrentVersion] = useState("0.1.0");
  const [updateUrl, setUpdateUrl] = useState(
    (settings as unknown as Record<string, string>).update_manifest_url ?? ""
  );
  const [checking, setChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const refreshStatus = async () => {
    setLoading(true);
    try {
      const s = await systemGetStatus();
      setStatus(s);
    } catch (e) {
      console.error("systemGetStatus failed:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshStatus();
    getAppVersion().then(setCurrentVersion).catch(() => {});
    const id = setInterval(refreshStatus, 5000);
    return () => clearInterval(id);
  }, []);

  const handleCheckUpdate = async () => {
    setChecking(true);
    setUpdateResult(null);
    try {
      if (updateUrl.trim()) {
        // simpan ke DB agar persisten
        await set("update_manifest_url" as never, updateUrl.trim() as never);
      }
      const res = await checkUpdate(updateUrl.trim() || null);
      setUpdateResult(res);
    } catch (e) {
      setUpdateResult({
        current_version: currentVersion,
        latest_version: null,
        update_available: false,
        notes: null,
        download_url: null,
        error: String(e),
      });
    } finally {
      setChecking(false);
    }
  };

  const memPct =
    status && status.memory_total_mb > 0
      ? Math.round((status.memory_used_mb / status.memory_total_mb) * 100)
      : 0;

  return (
    <div className="max-w-4xl space-y-5">
      {/* Clock & OS card */}
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)]">
            Waktu saat ini
          </p>
          <p className="text-2xl font-mono font-semibold mt-1">
            {now.toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {now.toLocaleDateString("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-[var(--color-text-tertiary)] flex items-center justify-end gap-1">
            <Monitor size={12} /> {status ? `${status.os_name} ${status.os_version}` : "Memuat OS…"}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Host: <span className="font-mono">{status?.hostname ?? "-"}</span>
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
            Uptime: {status ? formatUptime(status.uptime_seconds) : "…"}
          </p>
        </div>
      </div>

      {/* System metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
              <Cpu size={13} /> CPU & RAM
            </h3>
            <button
              onClick={refreshStatus}
              className="p-1.5 rounded-md text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
              title="Refresh"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--color-text-secondary)]">CPU</span>
                <span className="font-mono">{status ? `${status.cpu_percent.toFixed(1)}%` : "…"}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent)] rounded-full transition-[width] duration-500"
                  style={{ width: `${Math.min(100, status?.cpu_percent ?? 0)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--color-text-secondary)]">RAM</span>
                <span className="font-mono">
                  {status
                    ? `${status.memory_used_mb} / ${status.memory_total_mb} MB (${memPct}%)`
                    : "…"}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-success)] rounded-full transition-[width] duration-500"
                  style={{ width: `${memPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5">
          <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
            <HardDrive size={13} /> Disk
          </h3>
          <div className="mt-3 space-y-2 max-h-32 overflow-y-auto pr-1">
            {(status?.disks ?? []).map((d) => {
              const used = Math.max(0, d.total_gb - d.free_gb);
              const pct = d.total_gb > 0 ? Math.round((used / d.total_gb) * 100) : 0;
              return (
                <div key={d.mount_point} className="text-xs">
                  <div className="flex justify-between">
                    <span className="font-mono">{d.mount_point}</span>
                    <span className="text-[var(--color-text-secondary)] font-mono">
                      {d.free_gb} GB bebas / {d.total_gb} GB
                    </span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--color-warning)] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {(!status || status.disks.length === 0) && (
              <p className="text-xs text-[var(--color-text-tertiary)]">Memuat info disk…</p>
            )}
          </div>
        </div>
      </div>

      {/* Update checker */}
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
              <DownloadCloud size={13} /> Update Checker
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">
              Versi terpasang: <span className="font-mono">v{currentVersion}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={updateUrl}
              onChange={(e) => setUpdateUrl(e.target.value)}
              placeholder="https://.../latest.json"
              className="w-64 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[var(--color-accent)]"
            />
            <button
              onClick={handleCheckUpdate}
              disabled={checking}
              className="flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition-colors"
            >
              <RefreshCw size={13} className={checking ? "animate-spin" : ""} />
              Cek Update
            </button>
          </div>
        </div>

        {updateResult && (
          <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-3 py-2.5 text-xs">
            {updateResult.error ? (
              <p className="text-[var(--color-warning)] flex items-center gap-1.5">
                <AlertCircle size={13} /> {updateResult.error}
              </p>
            ) : updateResult.update_available ? (
              <div className="space-y-1">
                <p className="text-[var(--color-success)] font-medium flex items-center gap-1.5">
                  <CheckCircle2 size={13} /> Versi baru tersedia: v{updateResult.latest_version}
                </p>
                {updateResult.notes && (
                  <p className="text-[var(--color-text-secondary)]">{updateResult.notes}</p>
                )}
                {updateResult.download_url && (
                  <p className="font-mono text-[11px] break-all text-[var(--color-text-tertiary)]">
                    {updateResult.download_url}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[var(--color-text-secondary)] flex items-center gap-1.5">
                <Clock size={13} /> Aplikasi sudah di versi terbaru (v
                {updateResult.current_version}).
              </p>
            )}
          </div>
        )}

        <p className="text-[11px] text-[var(--color-text-tertiary)] mt-2">
          Format manifest: <code className="font-mono">{`{"version":"0.2.0","notes":"...","url":"..."}`}</code>
        </p>
      </div>
    </div>
  );
}