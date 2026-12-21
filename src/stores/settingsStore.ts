import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { reportError } from "../lib/errors";

export interface AureoSettings {
  theme: "dark" | "light";
  notch_pinned: boolean;
  notch_compact_width: number;
  notch_compact_height: number;
  notch_expanded_width: number;
  notch_expanded_height: number;
  notch_top_offset: number;
  notch_opacity: number;
  animations_enabled: boolean;
  startup_enabled: boolean;
  notifications_enabled: boolean;
  hotkey_toggle_notch: string;
  update_manifest_url: string;
  notch_lyrics_mode: boolean;
  notch_compact_lyrics_width: number;
  notch_lyrics_height: number;
  lyrics_offset_ms: number;
  notch_corner_radius: number;
  notch_docked_flare: number;
}

export const DEFAULT_SETTINGS: AureoSettings = {
  theme: "dark",
  notch_pinned: false,
  notch_compact_width: 280,
  notch_compact_height: 44,
  notch_expanded_width: 460,
  notch_expanded_height: 220,
  notch_top_offset: 6,
  notch_opacity: 0.94,
  animations_enabled: true,
  startup_enabled: false,
  notifications_enabled: true,
  hotkey_toggle_notch: "Alt+Space",
  update_manifest_url: "",
  notch_lyrics_mode: false,
  notch_compact_lyrics_width: 420,
  notch_lyrics_height: 340,
  lyrics_offset_ms: 0,
  notch_corner_radius: 22,
  notch_docked_flare: 12,
};

interface SettingsState {
  settings: AureoSettings;
  loaded: boolean;
  load: () => Promise<void>;
  set: <K extends keyof AureoSettings>(key: K, value: AureoSettings[K]) => Promise<void>;
  setRaw: (key: string, value: string) => void;
}

function parseValue<K extends keyof AureoSettings>(key: K, raw: string): AureoSettings[K] {
  const def = DEFAULT_SETTINGS[key];
  if (typeof def === "boolean") return (raw === "true") as AureoSettings[K];
  if (typeof def === "number") {
    const n = Number(raw);
    return (Number.isFinite(n) ? n : def) as AureoSettings[K];
  }
  return raw as AureoSettings[K];
}

function applyTheme(theme: "dark" | "light") {
  document.documentElement.dataset.theme = theme;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  loaded: false,

  load: async () => {
    try {
      const raw = await invoke<Record<string, string>>("get_all_settings");
      const next = { ...DEFAULT_SETTINGS };

      (Object.keys(DEFAULT_SETTINGS) as (keyof AureoSettings)[]).forEach((k) => {
        if (raw[k] !== undefined) {
          (next as any)[k] = parseValue(k, raw[k]);
        }
      });

      applyTheme(next.theme);
      set({ settings: next, loaded: true });

      // Pastikan geometri notch mengikuti setting yang tersimpan
      try {
        await invoke("notch_reposition");
      } catch {
        // window notch mungkin belum siap
      }
      } catch (e) {
        reportError("Gagal memuat pengaturan", e);
        applyTheme(get().settings.theme);
        set({ loaded: true });
      }
  },

  set: async (key, value) => {
    const prev = get().settings;
    const next = { ...prev, [key]: value };
    set({ settings: next });

    if (key === "theme") applyTheme(value as "dark" | "light");

    try {
      await invoke("set_setting", {
        key,
        value: typeof value === "boolean" ? String(value) : String(value),
      });
    } catch (e) {
      console.error(`set_setting(${String(key)}) failed:`, e);
      set({ settings: prev });
      if (key === "theme") applyTheme(prev.theme);
    }
  },

  setRaw: (key, value) => {
    const current = get().settings;
    if (!(key in DEFAULT_SETTINGS)) return;
    const typedKey = key as keyof AureoSettings;
    const parsed = parseValue(typedKey, value);
    const next = { ...current, [typedKey]: parsed };
    set({ settings: next });
    if (typedKey === "theme") applyTheme(parsed as "dark" | "light");
  },
}));

// Dengarkan perubahan dari window lain
export function subscribeSettingsEvents() {
  let unlisten: (() => void) | null = null;

  listen<{ key: string; value: string }>("settings-changed", (event) => {
    useSettingsStore.getState().setRaw(event.payload.key, event.payload.value);
  }).then((fn) => {
    unlisten = fn;
  });

  return () => {
    if (unlisten) unlisten();
  };
}