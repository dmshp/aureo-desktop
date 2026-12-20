import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/shelf";

interface ShelfStore {
  items: api.ShelfItem[];
  loaded: boolean;
  init: () => Promise<void>;
  load: () => Promise<void>;
  addPaths: (paths: string[], groupName?: string | null) => Promise<void>;
  pickFiles: (groupName?: string | null) => Promise<void>;
  pickFolder: (groupName?: string | null) => Promise<void>;
  update: (id: number, label: string, groupName?: string | null) => Promise<void>;
  remove: (id: number) => Promise<void>;
  open: (id: number) => Promise<void>;
}

export const useShelfStore = create<ShelfStore>((set, get) => ({
  items: [],
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    await get().load();
    await listen("shelf-changed", () => {
      get().load();
    });
  },

  load: async () => {
    try {
      const items = await api.shelfList();
      set({ items, loaded: true });
    } catch (e) {
      console.error("shelf load failed:", e);
      set({ loaded: true });
    }
  },

  addPaths: async (paths, groupName) => {
    if (paths.length === 0) return;
    await api.shelfAddPaths(paths, groupName);
    await get().load();
  },

  pickFiles: async (groupName) => {
    const added = await api.shelfPickFiles(groupName);
    if (added.length > 0) await get().load();
  },

  pickFolder: async (groupName) => {
    const added = await api.shelfPickFolder(groupName);
    if (added.length > 0) await get().load();
  },

  update: async (id, label, groupName) => {
    await api.shelfUpdate(id, label, groupName);
    await get().load();
  },

  remove: async (id) => {
    await api.shelfRemove(id);
    await get().load();
  },

  open: async (id) => {
    try {
      await api.shelfOpen(id);
    } catch (e) {
      console.error("shelfOpen failed:", e);
      throw e;
    }
  },
}));