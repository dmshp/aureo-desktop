import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/notes";
import { reportError } from "../lib/errors";

interface NoteStore {
  notes: api.Note[];
  loaded: boolean;
  init: () => Promise<void>;
  load: () => Promise<void>;
  create: (title: string | null, content: string, noteDate: string | null) => Promise<void>;
  update: (
    id: number,
    title: string | null,
    content: string,
    noteDate: string | null
  ) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useNoteStore = create<NoteStore>((set, get) => ({
  notes: [],
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    await get().load();
    await listen("notes-changed", () => {
      get().load();
    });
  },

  load: async () => {
    try {
      const notes = await api.notesList();
      set({ notes, loaded: true });
    } catch (e) {
      console.error("notes load failed:", e);
      set({ loaded: true });
    }
  },

    create: async (title, content, noteDate) => {
    try {
      await api.notesCreate(title, content, noteDate);
      await get().load();
    } catch (e) {
      reportError("Gagal menyimpan catatan", e);
    }
  },

  update: async (id, title, content, noteDate) => {
    try {
      await api.notesUpdate(id, title, content, noteDate);
      await get().load();
    } catch (e) {
      reportError("Gagal memperbarui catatan", e);
    }
  },

  remove: async (id) => {
    try {
      await api.notesDelete(id);
      await get().load();
    } catch (e) {
      reportError("Gagal menghapus catatan", e);
    }
  },
}));