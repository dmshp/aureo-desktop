import { Play, Pause, RotateCcw, SkipForward } from "lucide-react";
import { useFocusStore } from "../../stores/focusStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { computeRemainingMs, formatMs, type FocusMode } from "../../lib/focus";

const SHORT_LABELS: Record<FocusMode, string> = {
  work: "Fokus",
  short_break: "Short",
  long_break: "Long",
  countdown: "Count",
};

const COLORS: Record<FocusMode, string> = {
  work: "#6366f1",
  short_break: "#22c55e",
  long_break: "#3b82f6",
  countdown: "#f59e0b",
};

export default function FocusNotchTab() {
  const { state, nowMs, start, pause, resume, reset, setMode, skip } = useFocusStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");

  if (!state) return null;

  const remaining = computeRemainingMs(state, nowMs);
  const total = state.total_ms || 1;
  const pct = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));
  const color = COLORS[state.mode];

  const borderColor = isLight
    ? "rgba(0, 16, 91, 0.12)"
    : "rgba(201, 181, 224, 0.14)";
  const mutedBg = isLight
    ? "rgba(0, 16, 91, 0.05)"
    : "rgba(201, 181, 224, 0.08)";
  const activeBg = isLight
    ? "rgba(96, 97, 182, 0.14)"
    : "rgba(96, 97, 182, 0.30)";

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(Object.keys(SHORT_LABELS) as FocusMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              style={{
                backgroundColor: state.mode === m ? activeBg : "transparent",
              }}
              className="px-1.5 py-0.5 rounded-md text-[10px] opacity-80 hover:opacity-100 transition-colors"
            >
              {SHORT_LABELS[m]}
            </button>
          ))}
        </div>
        <span className="text-[10px] opacity-50">
          Siklus {state.cycles_completed}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[26px] leading-none font-mono font-semibold tracking-tight">
            {formatMs(remaining)}
          </span>
          <div
            className="mt-1.5 h-1 w-36 rounded-full overflow-hidden"
            style={{ backgroundColor: mutedBg }}
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${pct}%`, backgroundColor: color }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {state.status === "idle" && (
            <button
              onClick={() => start(state.mode)}
              style={{ backgroundColor: color }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-white"
            >
              <Play size={12} /> Mulai
            </button>
          )}
          {state.status === "running" && (
            <>
              <button
                onClick={pause}
                style={{ backgroundColor: color }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-white"
              >
                <Pause size={12} />
              </button>
              <button
                onClick={skip}
                style={{ backgroundColor: mutedBg, borderColor }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] border"
              >
                <SkipForward size={12} />
              </button>
              <button
                onClick={() => reset()}
                style={{ backgroundColor: mutedBg, borderColor }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] border"
              >
                <RotateCcw size={12} />
              </button>
            </>
          )}
          {state.status === "paused" && (
            <>
              <button
                onClick={resume}
                style={{ backgroundColor: color }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-white"
              >
                <Play size={12} />
              </button>
              <button
                onClick={skip}
                style={{ backgroundColor: mutedBg, borderColor }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] border"
              >
                <SkipForward size={12} />
              </button>
              <button
                onClick={() => reset()}
                style={{ backgroundColor: mutedBg, borderColor }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] border"
              >
                <RotateCcw size={12} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}