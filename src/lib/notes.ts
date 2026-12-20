import { invoke } from "@tauri-apps/api/core";

export interface Note {
  id: number;
  title: string;
  content: string;
  note_date: string | null;
  updated_at: string;
}

export const notesList = () => invoke<Note[]>("notes_list");
export const notesCreate = (title: string | null, content: string, noteDate: string | null) =>
  invoke<Note>("notes_create", { title, content, noteDate });
export const notesUpdate = (
  id: number,
  title: string | null,
  content: string,
  noteDate: string | null
) => invoke<Note>("notes_update", { id, title, content, noteDate });
export const notesDelete = (id: number) => invoke<void>("notes_delete", { id });