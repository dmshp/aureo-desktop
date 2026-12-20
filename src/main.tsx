import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { useSettingsStore, subscribeSettingsEvents } from "./stores/settingsStore";
import { useFocusStore } from "./stores/focusStore";
import { useTodoStore } from "./stores/todoStore";
import { useMediaStore } from "./stores/mediaStore";
import { useShelfStore } from "./stores/shelfStore";
import { useNoteStore } from "./stores/noteStore";
import "./styles/tokens.css";
import "./styles/globals.css";

try {
  document.documentElement.dataset.window = getCurrentWindow().label;
} catch {
  document.documentElement.dataset.window = "main";
}

subscribeSettingsEvents();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

(async () => {
  try {
    await useSettingsStore.getState().load();
  } catch (e) {
    console.error("settings init failed:", e);
  }

  await Promise.allSettled([
    useFocusStore.getState().init(),
    useTodoStore.getState().init(),
    useMediaStore.getState().init(),
    useShelfStore.getState().init(),
    useNoteStore.getState().init(),
  ]);
})();