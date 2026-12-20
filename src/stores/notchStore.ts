import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useSettingsStore } from "./settingsStore";

export type NotchTab = "music" | "focus" | "todo" | "shelf";

interface NotchState {
  expanded: boolean;
  activeTab: NotchTab;
  setExpanded: (expanded: boolean) => Promise<void>;
  setActiveTab: (tab: NotchTab) => void;
  togglePinned: () => Promise<void>;
  collapse: () => Promise<void>;
  syncExpandedFromBackend: (expanded: boolean) => void;
}

export const useNotchStore = create<NotchState>((set, get) => ({
  expanded: false,
  activeTab: "music",

  setExpanded: async (expanded) => {
    if (get().expanded === expanded) return;
    set({ expanded });
    try {
      await invoke("notch_set_expanded", { expanded });
    } catch (e) {
      console.error("notch_set_expanded failed:", e);
    }
  },

  syncExpandedFromBackend: (expanded) => {
    if (get().expanded !== expanded) {
      set({ expanded });
    }
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  togglePinned: async () => {
    const current = useSettingsStore.getState().settings.notch_pinned;
    await useSettingsStore.getState().set("notch_pinned", !current);
  },

  collapse: async () => {
    const pinned = useSettingsStore.getState().settings.notch_pinned;
    if (pinned) return;
    await get().setExpanded(false);
  },
}));

let notchSyncInitialized = false;
export function ensureNotchEventSync() {
  if (notchSyncInitialized) return;
  notchSyncInitialized = true;
  listen<boolean>("notch-expanded-changed", (e) => {
    useNotchStore.getState().syncExpandedFromBackend(e.payload);
  }).catch(() => {});
}