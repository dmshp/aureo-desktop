import { invoke } from "@tauri-apps/api/core";

export interface TodoCategory {
  id: number;
  name: string;
}

export interface Todo {
  id: number;
  title: string;
  description: string | null;
  done: boolean;
  priority: number; // 0 low, 1 medium, 2 high
  deadline: string | null;
  category_id: number | null;
  category_name: string | null;
  created_at: string;
  updated_at: string;
}

export const todoList = () => invoke<Todo[]>("todo_list");

export const todoCreate = (input: {
  title: string;
  description?: string | null;
  priority?: number;
  deadline?: string | null;
  categoryId?: number | null;
}) =>
  invoke<Todo>("todo_create", {
    title: input.title,
    description: input.description ?? null,
    priority: input.priority ?? 1,
    deadline: input.deadline ?? null,
    categoryId: input.categoryId ?? null,
  });

export const todoUpdate = (input: {
  id: number;
  title: string;
  description?: string | null;
  done: boolean;
  priority: number;
  deadline?: string | null;
  categoryId?: number | null;
}) =>
  invoke<Todo>("todo_update", {
    id: input.id,
    title: input.title,
    description: input.description ?? null,
    done: input.done,
    priority: input.priority,
    deadline: input.deadline ?? null,
    categoryId: input.categoryId ?? null,
  });

export const todoToggle = (id: number, done: boolean) =>
  invoke<Todo>("todo_toggle", { id, done });
export const todoDelete = (id: number) => invoke<void>("todo_delete", { id });
export const todoClearCompleted = () => invoke<number>("todo_clear_completed");
export const todoCategoriesList = () => invoke<TodoCategory[]>("todo_categories_list");
export const todoCategoryCreate = (name: string) =>
  invoke<TodoCategory>("todo_category_create", { name });
export const todoCategoryDelete = (id: number) =>
  invoke<void>("todo_category_delete", { id });