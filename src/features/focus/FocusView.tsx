import { Play, Pause, RotateCcw, SkipForward, Timer } from "lucide-react";
import {
  useFocusStore,
} from "../../stores/focusStore";
import {
  computeRemainingMs,
  formatMs,
  type FocusMode,
} from "../../lib/focus";

const MODE_LABELS: Record<FocusMode, string> = {
  work: "Fokus",
  short_break: "Short Break",
  long_break: "Long Break",
  countdown: "Countdown",
};

const MODE_COLORS: Record<FocusMode, string> = {
  work: "#6366f1",
  short_break: "#22c55e",
  long_break: "#3b82f6",
  countdown: "#f59e0b",
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <p className="text-xl font-semibold mt-1 font-mono">{value}</p>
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
    <label className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-[var(--color-text-secondary)]">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
          }}
          className="w-20 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2 py-1 text-sm font-mono outline-none focus:border-[var(--color-accent)] disabled:opacity-50"
        />
        <span className="text-xs text-[var(--color-text-tertiary)] w-8">{suffix}</span>
      </div>
    </label>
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
      <h2 className="text-2xl font-semibold tracking-tight">Focus Timer</h2>
      <p className="text-sm text-[var(--color-text-secondary)] mt-1">
        Pomodoro & countdown berbasis timestamp absolut — tetap akurat saat window tidak aktif atau komputer sleep/resume.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6">
        {/* Timer card */}
        <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 flex flex-col items-center">
          {/* Mode selector */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {(Object.keys(MODE_LABELS) as FocusMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium transition-colors ${
                  state.mode === m
                    ? "text-white"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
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
              <span className="text-[44px] font-mono font-semibold tracking-tight leading-none">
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
              <input
                type="number"
                min={1}
                max={240}
                value={state.countdown_min}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) updateConfig({ countdownMin: Math.max(1, Math.min(240, Math.round(n))) });
                }}
                className="w-16 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2 py-1 font-mono text-center outline-none focus:border-[var(--color-accent)]"
              />
              <span>menit</span>
            </div>
          )}

          {/* Controls */}
          <div className="mt-6 flex items-center gap-2">
            {state.status === "idle" && (
              <button
                onClick={() => start(state.mode)}
                className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-4 py-2 text-sm font-medium text-white transition-colors"
              >
                <Play size={15} /> Mulai
              </button>
            )}

            {state.status === "running" && (
              <>
                <button
                  onClick={pause}
                  className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-4 py-2 text-sm font-medium text-white transition-colors"
                >
                  <Pause size={15} /> Jeda
                </button>
                <button
                  onClick={skip}
                  className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-2 text-sm transition-colors"
                >
                  <SkipForward size={15} /> Lewati
                </button>
              </>
            )}

            {state.status === "paused" && (
              <>
                <button
                  onClick={resume}
                  className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-4 py-2 text-sm font-medium text-white transition-colors"
                >
                  <Play size={15} /> Lanjut
                </button>
                <button
                  onClick={skip}
                  className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-2 text-sm transition-colors"
                >
                  <SkipForward size={15} /> Lewati
                </button>
              </>
            )}

            {isActive && (
              <button
                onClick={() => reset()}
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-2 text-sm transition-colors"
              >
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
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5">
            <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)]">
              Konfigurasi Durasi
            </h3>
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
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5">
            <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)]">
              Statistik Sesi
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <StatCard
                label="Hari ini"
                value={`${stats?.today_completed ?? 0} sesi · ${Math.round((stats?.today_focus_seconds ?? 0) / 60)}m`}
              />
              <StatCard
                label="7 hari"
                value={`${stats?.week_completed ?? 0} sesi · ${Math.round((stats?.week_focus_seconds ?? 0) / 60)}m`}
              />
              <StatCard
                label="Total sesi"
                value={`${stats?.total_completed ?? 0} sesi`}
              />
              <StatCard
                label="Total fokus"
                value={`${Math.round((stats?.total_focus_seconds ?? 0) / 60)} menit`}
              />
            </div>

            <div className="mt-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)] mb-2">
                Riwayat terakhir
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {(stats?.recent_sessions ?? []).length === 0 && (
                  <p className="text-xs text-[var(--color-text-tertiary)]">
                    Belum ada sesi tercatat.
                  </p>
                )}
                {(stats?.recent_sessions ?? []).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between text-xs py-1.5 px-2 rounded-[var(--radius-md)] bg-[var(--color-bg-tertiary)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            MODE_COLORS[(s.mode as FocusMode) ?? "work"] ?? "#6366f1",
                        }}
                      />
                      <span className="truncate">{MODE_LABELS[(s.mode as FocusMode) ?? "work"] ?? s.mode}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[var(--color-text-secondary)]">
                      <span className="font-mono">{Math.round(s.duration_seconds / 60)}m</span>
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
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}