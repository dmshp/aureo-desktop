import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/shelf";
import { reportError } from "../lib/errors";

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
    try {
      await api.shelfAddPaths(paths, groupName);
      await get().load();
    } catch (e) {
      reportError("Gagal menambahkan item ke Shelf", e);
    }
  },

  pickFiles: async (groupName) => {
    try {
      const added = await api.shelfPickFiles(groupName);
      if (added.length > 0) await get().load();
    } catch (e) {
      reportError("Gagal memilih file", e);
    }
  },

  pickFolder: async (groupName) => {
    try {
      const added = await api.shelfPickFolder(groupName);
      if (added.length > 0) await get().load();
    } catch (e) {
      reportError("Gagal memilih folder", e);
    }
  },

  update: async (id, label, groupName) => {
    try {
      await api.shelfUpdate(id, label, groupName);
      await get().load();
    } catch (e) {
      reportError("Gagal menyimpan item Shelf", e);
    }
  },

  remove: async (id) => {
    try {
      await api.shelfRemove(id);
      await get().load();
    } catch (e) {
      reportError("Gagal menghapus item Shelf", e);
    }
  },

  open: async (id) => {
    try {
      await api.shelfOpen(id);
    } catch (e) {
      reportError("Gagal membuka file", e);
      throw e;
    }
  },
}));