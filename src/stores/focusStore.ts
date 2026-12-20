import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/focus";
import { useToastStore } from "./toastStore";
import { useSettingsStore } from "./settingsStore";
import { playCompletionBeep } from "../lib/sound";
import { isNotchWindow } from "../lib/window";

interface FocusStore {
  state: api.FocusState | null;
  stats: api.FocusStats | null;
  nowMs: number;
  initialized: boolean;
  init: () => Promise<void>;
  refreshState: () => Promise<void>;
  refreshStats: () => Promise<void>;
  start: (mode?: api.FocusMode, durationSeconds?: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: (mode?: api.FocusMode) => Promise<void>;
  setMode: (mode: api.FocusMode, durationSeconds?: number) => Promise<void>;
  skip: () => Promise<void>;
  setConfig: (cfg: Parameters<typeof api.focusSetConfig>[0]) => Promise<void>;
}

export const useFocusStore = create<FocusStore>((set, get) => ({
  state: null,
  stats: null,
  nowMs: Date.now(),
  initialized: false,

  init: async () => {
    if (get().initialized) return;
    set({ initialized: true });

    await Promise.all([get().refreshState(), get().refreshStats()]);

    setInterval(() => {
      set({ nowMs: Date.now() });
    }, 250);

    await listen<api.FocusState>("focus-state-changed", (e) => {
      set({ state: e.payload, nowMs: Date.now() });
      get().refreshStats();
    });

    await listen<api.FocusCompletedPayload>("focus-completed", (e) => {
      const p = e.payload;
      const title =
        p.mode === "work"
          ? "Sesi fokus selesai!"
          : p.mode === "countdown"
          ? "Countdown selesai!"
          : "Waktu istirahat selesai!";

      const nextLabel =
        p.next_mode === "short_break"
          ? "Short break"
          : p.next_mode === "long_break"
          ? "Long break"
          : p.next_mode === "work"
          ? "Fokus"
          : "Countdown";

      const mins = Math.max(1, Math.round(p.duration_seconds / 60));

      useToastStore.getState().push({
        title,
        message: p.auto_started
          ? `${nextLabel} dimulai otomatis.`
          : `Durasi ${mins} menit. Berikutnya: ${nextLabel}.`,
        kind: "success",
      });

      if (
        useSettingsStore.getState().settings.notifications_enabled &&
        isNotchWindow()
      ) {
        playCompletionBeep();
      }

      get().refreshState();
      get().refreshStats();
    });
  },

  refreshState: async () => {
    try {
      const s = await api.focusGetState();
      set({ state: s, nowMs: Date.now() });
    } catch (e) {
      console.error("focusGetState failed:", e);
    }
  },

  refreshStats: async () => {
    try {
      const st = await api.focusGetStats();
      set({ stats: st });
    } catch (e) {
      console.error("focusGetStats failed:", e);
    }
  },

  start: async (mode, durationSeconds) => {
    const s = await api.focusStart(mode, durationSeconds);
    set({ state: s, nowMs: Date.now() });
    get().refreshStats();
  },

  pause: async () => {
    const s = await api.focusPause();
    set({ state: s });
  },

  resume: async () => {
    const s = await api.focusResume();
    set({ state: s, nowMs: Date.now() });
  },

  reset: async (mode) => {
    const s = await api.focusReset(mode);
    set({ state: s });
  },

  setMode: async (mode, durationSeconds) => {
    const s = await api.focusSetMode(mode, durationSeconds);
    set({ state: s });
  },

  skip: async () => {
    const s = await api.focusSkip();
    set({ state: s });
    get().refreshStats();
  },

  setConfig: async (cfg) => {
    const s = await api.focusSetConfig(cfg);
    set({ state: s });
  },
}));