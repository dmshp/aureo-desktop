import { Play, Pause, RotateCcw, SkipForward, Timer, History } from "lucide-react";
import { useFocusStore } from "../../stores/focusStore";
import {
  computeRemainingMs,
  formatMs,
  type FocusMode,
} from "../../lib/focus";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import NumberStepper from "../../components/NumberStepper";

const MODE_LABELS: Record<FocusMode, string> = {
  work: "Fokus",
  short_break: "Short Break",
  long_break: "Long Break",
  countdown: "Countdown",
};

const MODE_COLORS: Record<FocusMode, string> = {
  work: "#6061b6",
  short_break: "#3bb98d",
  long_break: "#4b6fd6",
  countdown: "#d99a2b",
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="aureo-card-subtle px-4 py-3">
      <p className="aureo-section-title">{label}</p>
      <p className="text-lg font-semibold mt-1 font-mono tabular-nums">{value}</p>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  suffix = "mnt",
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-sm text-[var(--color-text-secondary)]">{label}</span>
      <NumberStepper
        value={value}
        min={min}
        max={max}
        suffix={suffix}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}

export default function FocusView() {
  const { state, stats, nowMs, start, pause, resume, reset, setMode, skip, setConfig } =
    useFocusStore();

  if (!state) {
    return (
      <div className="text-sm text-[var(--color-text-secondary)]">
        Memuat Focus Timer…
      </div>
    );
  }

  const remaining = computeRemainingMs(state, nowMs);
  const total = state.total_ms || 1;
  const elapsedPct = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));

  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (elapsedPct / 100) * circumference;
  const color = MODE_COLORS[state.mode];

  const updateConfig = (patch: Partial<{
    workDurationMin: number;
    shortBreakMin: number;
    longBreakMin: number;
    longBreakInterval: number;
    countdownMin: number;
    autoStartBreaks: boolean;
    autoStartWork: boolean;
  }>) => {
    setConfig({
      workDurationMin: state.work_duration_min,
      shortBreakMin: state.short_break_min,
      longBreakMin: state.long_break_min,
      longBreakInterval: state.long_break_interval,
      countdownMin: state.countdown_min,
      autoStartBreaks: state.auto_start_breaks,
      autoStartWork: state.auto_start_work,
      ...patch,
    });
  };

  const isActive = state.status !== "idle";

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Focus Timer"
        description="Pomodoro & countdown berbasis timestamp absolut — tetap akurat saat window tidak aktif atau komputer sleep/resume."
        icon={Timer}
      />

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6">
        {/* Timer card */}
        <section className="aureo-card p-6 flex flex-col items-center">
          {/* Mode selector */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {(Object.keys(MODE_LABELS) as FocusMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium transition-colors border ${
                  state.mode === m
                    ? "text-white border-transparent"
                    : "text-[var(--color-text-secondary)] border-transparent hover:bg-[var(--color-bg-hover)]"
                }`}
                style={state.mode === m ? { backgroundColor: MODE_COLORS[m] } : undefined}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          {/* Ring + time */}
          <div className="relative mt-6 flex items-center justify-center">
            <svg width="220" height="220" className="-rotate-90">
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="10"
              />
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 250ms linear" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[44px] font-mono font-semibold tracking-tight leading-none tabular-nums">
                {formatMs(remaining)}
              </span>
              <span className="text-xs text-[var(--color-text-tertiary)] mt-2 uppercase tracking-wider">
                {state.status === "running"
                  ? "Berjalan"
                  : state.status === "paused"
                  ? "Dijeda"
                  : "Siap"}
              </span>
            </div>
          </div>

          {/* Countdown quick minutes */}
          {state.mode === "countdown" && state.status === "idle" && (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
              <span>Durasi countdown:</span>
              <NumberStepper
                value={state.countdown_min}
                min={1}
                max={240}
                suffix="menit"
                onChange={(v) => updateConfig({ countdownMin: v })}
              />
            </div>
          )}

          {/* Controls */}
          <div className="mt-6 flex items-center gap-2 flex-wrap justify-center">
            {state.status === "idle" && (
              <button
                onClick={() => start(state.mode)}
                className="aureo-btn aureo-btn-primary"
              >
                <Play size={15} /> Mulai
              </button>
            )}

            {state.status === "running" && (
              <>
                <button onClick={pause} className="aureo-btn aureo-btn-primary">
                  <Pause size={15} /> Jeda
                </button>
                <button onClick={skip} className="aureo-btn aureo-btn-secondary">
                  <SkipForward size={15} /> Lewati
                </button>
              </>
            )}

            {state.status === "paused" && (
              <>
                <button onClick={resume} className="aureo-btn aureo-btn-primary">
                  <Play size={15} /> Lanjut
                </button>
                <button onClick={skip} className="aureo-btn aureo-btn-secondary">
                  <SkipForward size={15} /> Lewati
                </button>
              </>
            )}

            {isActive && (
              <button onClick={() => reset()} className="aureo-btn aureo-btn-secondary">
                <RotateCcw size={15} /> Reset
              </button>
            )}
          </div>

          {/* Cycle info */}
          <div className="mt-5 text-xs text-[var(--color-text-tertiary)] flex items-center gap-2">
            <Timer size={13} />
            <span>
              Siklus fokus: {state.cycles_completed} selesai · long break setiap{" "}
              {state.long_break_interval} sesi
            </span>
          </div>
        </section>

        {/* Right column: config + stats */}
        <div className="flex flex-col gap-6">
          {/* Config */}
          <section className="aureo-card p-5">
            <h3 className="aureo-section-title">Konfigurasi Durasi</h3>
            <div className="mt-2 divide-y divide-[var(--color-border)]">
              <NumberField
                label="Fokus"
                value={state.work_duration_min}
                min={1}
                max={180}
                disabled={isActive}
                onChange={(v) => updateConfig({ workDurationMin: v })}
              />
              <NumberField
                label="Short break"
                value={state.short_break_min}
                min={1}
                max={60}
                disabled={isActive}
                onChange={(v) => updateConfig({ shortBreakMin: v })}
              />
              <NumberField
                label="Long break"
                value={state.long_break_min}
                min={1}
                max={120}
                disabled={isActive}
                onChange={(v) => updateConfig({ longBreakMin: v })}
              />
              <NumberField
                label="Long break tiap"
                value={state.long_break_interval}
                min={2}
                max={12}
                suffix="sesi"
                disabled={isActive}
                onChange={(v) => updateConfig({ longBreakInterval: v })}
              />
              <NumberField
                label="Countdown default"
                value={state.countdown_min}
                min={1}
                max={240}
                disabled={isActive}
                onChange={(v) => updateConfig({ countdownMin: v })}
              />
            </div>

            <div className="mt-3 space-y-2.5">
              <label className="flex items-center justify-between text-sm text-[var(--color-text-secondary)]">
                <span>Auto-start break</span>
                <input
                  type="checkbox"
                  checked={state.auto_start_breaks}
                  onChange={(e) => updateConfig({ autoStartBreaks: e.target.checked })}
                  className="accent-[var(--color-accent)] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-sm text-[var(--color-text-secondary)]">
                <span>Auto-start fokus</span>
                <input
                  type="checkbox"
                  checked={state.auto_start_work}
                  onChange={(e) => updateConfig({ autoStartWork: e.target.checked })}
                  className="accent-[var(--color-accent)] w-4 h-4"
                />
              </label>
            </div>
            {isActive && (
              <p className="text-[11px] text-[var(--color-text-tertiary)] mt-2">
                Durasi hanya bisa diubah saat timer tidak berjalan.
              </p>
            )}
          </section>

          {/* Stats */}
          <section className="aureo-card p-5">
            <h3 className="aureo-section-title">Statistik Sesi</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <StatCard
                label="Hari ini"
                value={`${stats?.today_completed ?? 0} sesi · ${Math.round(
                  (stats?.today_focus_seconds ?? 0) / 60
                )}m`}
              />
              <StatCard
                label="7 hari"
                value={`${stats?.week_completed ?? 0} sesi · ${Math.round(
                  (stats?.week_focus_seconds ?? 0) / 60
                )}m`}
              />
              <StatCard label="Total sesi" value={`${stats?.total_completed ?? 0} sesi`} />
              <StatCard
                label="Total fokus"
                value={`${Math.round((stats?.total_focus_seconds ?? 0) / 60)} menit`}
              />
            </div>

            <div className="mt-4">
              <p className="aureo-section-title flex items-center gap-1.5 mb-2">
                <History size={12} /> Riwayat terakhir
              </p>

              {(stats?.recent_sessions ?? []).length === 0 ? (
                <EmptyState
                  compact
                  icon={History}
                  title="Belum ada sesi tercatat"
                  description="Selesaikan sesi fokus untuk melihat riwayat di sini."
                />
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {(stats?.recent_sessions ?? []).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-xs py-2 px-2.5 rounded-[var(--radius-md)] bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              MODE_COLORS[(s.mode as FocusMode) ?? "work"] ?? "#6061b6",
                          }}
                        />
                        <span className="truncate">
                          {MODE_LABELS[(s.mode as FocusMode) ?? "work"] ?? s.mode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[var(--color-text-secondary)]">
                        <span className="font-mono tabular-nums">
                          {Math.round(s.duration_seconds / 60)}m
                        </span>
                        <span
                          className={
                            s.completed
                              ? "text-[var(--color-success)]"
                              : "text-[var(--color-text-tertiary)]"
                          }
                        >
                          {s.completed ? "selesai" : "dihentikan"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}