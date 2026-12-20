import { getCurrentWindow } from "@tauri-apps/api/window";

export function currentWindowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    return "main";
  }
}

export function isNotchWindow(): boolean {
  return currentWindowLabel() === "notch";
}