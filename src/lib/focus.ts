import { invoke } from "@tauri-apps/api/core";

export type FocusMode = "work" | "short_break" | "long_break" | "countdown";
export type FocusStatus = "idle" | "running" | "paused";

export interface FocusState {
  mode: FocusMode;
  status: FocusStatus;
  total_ms: number;
  remaining_ms: number;
  ends_at_ms: number | null;
  started_at_ms: number | null;
  cycles_completed: number;
  work_duration_min: number;
  short_break_min: number;
  long_break_min: number;
  long_break_interval: number;
  countdown_min: number;
  auto_start_breaks: boolean;
  auto_start_work: boolean;
}

export interface FocusSession {
  id: number;
  started_at: string;
  duration_seconds: number;
  mode: FocusMode;
  completed: boolean;
}

export interface FocusStats {
  today_completed: number;
  today_focus_seconds: number;
  week_completed: number;
  week_focus_seconds: number;
  total_completed: number;
  total_focus_seconds: number;
  recent_sessions: FocusSession[];
}

export interface FocusCompletedPayload {
  mode: FocusMode;
  duration_seconds: number;
  next_mode: FocusMode;
  auto_started: boolean;
}

export function computeRemainingMs(state: FocusState | null, nowMs: number): number {
  if (!state) return 0;
  if (state.status === "running" && state.ends_at_ms != null) {
    return Math.max(0, state.ends_at_ms - nowMs);
  }
  return Math.max(0, state.remaining_ms);
}

export function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const focusGetState = () => invoke<FocusState>("focus_get_state");
export const focusStart = (mode?: FocusMode, durationSeconds?: number) =>
  invoke<FocusState>("focus_start", {
    mode: mode ?? null,
    durationSeconds: durationSeconds ?? null,
  });
export const focusPause = () => invoke<FocusState>("focus_pause");
export const focusResume = () => invoke<FocusState>("focus_resume");
export const focusReset = (mode?: FocusMode) =>
  invoke<FocusState>("focus_reset", { mode: mode ?? null });
export const focusSetMode = (mode: FocusMode, durationSeconds?: number) =>
  invoke<FocusState>("focus_set_mode", {
    mode,
    durationSeconds: durationSeconds ?? null,
  });
export const focusSetConfig = (cfg: {
  workDurationMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longBreakInterval: number;
  countdownMin: number;
  autoStartBreaks: boolean;
  autoStartWork: boolean;
}) => invoke<FocusState>("focus_set_config", cfg);
export const focusSkip = () => invoke<FocusState>("focus_skip");
export const focusGetStats = () => invoke<FocusStats>("focus_get_stats");