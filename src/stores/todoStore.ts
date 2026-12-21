import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/todo";
import { reportError } from "../lib/errors";

interface TodoStore {
  todos: api.Todo[];
  categories: api.TodoCategory[];
  loaded: boolean;
  init: () => Promise<void>;
  load: () => Promise<void>;
  create: (input: Parameters<typeof api.todoCreate>[0]) => Promise<void>;
  update: (input: Parameters<typeof api.todoUpdate>[0]) => Promise<void>;
  toggle: (id: number, done: boolean) => Promise<void>;
  remove: (id: number) => Promise<void>;
  clearCompleted: () => Promise<void>;
  addCategory: (name: string) => Promise<void>;
  removeCategory: (id: number) => Promise<void>;
}

export const useTodoStore = create<TodoStore>((set, get) => ({
  todos: [],
  categories: [],
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    await get().load();
    await listen("todos-changed", () => {
      get().load();
    });
  },

  load: async () => {
    try {
      const [todos, categories] = await Promise.all([
        api.todoList(),
        api.todoCategoriesList(),
      ]);
      set({ todos, categories, loaded: true });
    } catch (e) {
      console.error("todo load failed:", e);
      set({ loaded: true });
    }
  },

   create: async (input) => {
    try {
      await api.todoCreate(input);
      await get().load();
    } catch (e) {
      reportError("Gagal menambah tugas", e);
    }
  },

  update: async (input) => {
    try {
      await api.todoUpdate(input);
      await get().load();
    } catch (e) {
      reportError("Gagal menyimpan tugas", e);
    }
  },

  toggle: async (id, done) => {
    set((s) => ({
      todos: s.todos.map((t) => (t.id === id ? { ...t, done } : t)),
    }));
    try {
      await api.todoToggle(id, done);
    } catch (e) {
      reportError("Gagal mengubah status tugas", e);
    } finally {
      await get().load();
    }
  },

  remove: async (id) => {
    try {
      await api.todoDelete(id);
      await get().load();
    } catch (e) {
      reportError("Gagal menghapus tugas", e);
    }
  },

  clearCompleted: async () => {
    try {
      await api.todoClearCompleted();
      await get().load();
    } catch (e) {
      reportError("Gagal membersihkan tugas selesai", e);
    }
  },

  addCategory: async (name) => {
    try {
      await api.todoCategoryCreate(name);
      await get().load();
    } catch (e) {
      reportError("Gagal menambah kategori", e);
    }
  },

  removeCategory: async (id) => {
    try {
      await api.todoCategoryDelete(id);
      await get().load();
    } catch (e) {
      reportError("Gagal menghapus kategori", e);
    }
  },
}));