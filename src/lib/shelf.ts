import { invoke } from "@tauri-apps/api/core";

export interface ShelfItem {
  id: number;
  path: string;
  label: string;
  group_name: string | null;
  exists: boolean;
  is_dir: boolean;
  created_at: string;
}

export const shelfList = () => invoke<ShelfItem[]>("shelf_list");
export const shelfAddPaths = (paths: string[], groupName?: string | null) =>
  invoke<ShelfItem[]>("shelf_add_paths", {
    paths,
    groupName: groupName ?? null,
  });
export const shelfPickFiles = (groupName?: string | null) =>
  invoke<ShelfItem[]>("shelf_pick_files", {
    groupName: groupName ?? null,
  });
export const shelfPickFolder = (groupName?: string | null) =>
  invoke<ShelfItem[]>("shelf_pick_folder", {
    groupName: groupName ?? null,
  });
export const shelfUpdate = (id: number, label: string, groupName?: string | null) =>
  invoke<void>("shelf_update", {
    id,
    label,
    groupName: groupName ?? null,
  });
export const shelfRemove = (id: number) => invoke<void>("shelf_remove", { id });
export const shelfOpen = (id: number) => invoke<void>("shelf_open", { id });

export const shelfStartDrag = (paths: string[]) =>
  invoke<void>("shelf_start_drag", { paths });