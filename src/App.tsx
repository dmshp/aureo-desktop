import { useEffect, useState } from "react";
import type { ComponentType, MouseEvent as ReactMouseEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  LayoutDashboard,
  Music2,
  Timer,
  CheckSquare,
  FolderOpen,
  Calendar,
  Settings as SettingsIcon,
  Minus,
  X,
} from "lucide-react";
import { ping, dbHealth } from "./lib/tauri";
import { getAppVersion } from "./lib/system";
import { currentWindowLabel } from "./lib/window";
import NotchWindow from "./features/notch/NotchWindow";
import SettingsView from "./features/settings/SettingsView";
import FocusView from "./features/focus/FocusView";
import TodoView from "./features/todo/TodoView";
import MusicView from "./features/music/MusicView";
import ShelfView from "./features/shelf/ShelfView";
import CalendarView from "./features/calendar/CalendarView";
import SystemOverview from "./features/system/SystemOverview";
import ToastHost from "./components/ToastHost";
import ErrorBoundary from "./components/ErrorBoundary";
import PageHeader from "./components/PageHeader";
import { ensureNotchEventSync } from "./stores/notchStore";
import { useToastStore } from "./stores/toastStore";
import { useSettingsStore } from "./stores/settingsStore";
import aureoLogo from "./assets/aureo-logo.png";

interface Status {
  ping?: string;
  db?: string;
  err?: string;
}

type MainTab =
  | "overview"
  | "music"
  | "focus"
  | "todo"
  | "shelf"
  | "calendar"
  | "settings";

const VALID_TABS: MainTab[] = [
  "overview",
  "music",
  "focus",
  "todo",
  "shelf",
  "calendar",
  "settings",
];

const NAV_ITEMS: {
  id: MainTab;
  label: string;
  icon: ComponentType<{ size?: number }>;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "music", label: "Music", icon: Music2 },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "todo", label: "To-do", icon: CheckSquare },
  { id: "shelf", label: "Shelf", icon: FolderOpen },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

function MainWindow() {
  const [status, setStatus] = useState<Status>({});
  const [appVersion, setAppVersion] = useState("");
  const [tab, setTab] = useState<MainTab>(() => {
    const saved = useSettingsStore.getState().settings.ui_last_tab as MainTab | undefined;
    if (saved && VALID_TABS.includes(saved)) return saved;
    return "overview";
  });

  const closeToTray = useSettingsStore((s) => s.settings.close_to_tray);

  useEffect(() => {
    (async () => {
      try {
        const p = await ping();
        const d = await dbHealth();
        setStatus({ ping: p, db: d });
      } catch (e) {
        setStatus({ err: String(e) });
      }
    })();
    getAppVersion().then(setAppVersion).catch(() => {});
  }, []);

  useEffect(() => {
    const cur = useSettingsStore.getState().settings.ui_last_tab;
    if (cur !== tab) {
      useSettingsStore.getState().set("ui_last_tab", tab);
    }
  }, [tab]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen<string>("navigate-tab", (e) => {
      if (e.payload && VALID_TABS.includes(e.payload as MainTab)) {
        setTab(e.payload as MainTab);
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen<{ id: number; title: string; deadline: string }>(
      "todo-deadline-due",
      (e) => {
        useToastStore.getState().push({
          title: "To-do jatuh tempo",
          message: `${e.payload.title} — ${e.payload.deadline}`,
          kind: "warning",
        });
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Shortcut keyboard: Ctrl+1..7 pindah tab, Ctrl+W tutup
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const t = e.target;
      const isTyping =
        t instanceof HTMLElement &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable);
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        if (e.key >= "1" && e.key <= "7") {
          const item = NAV_ITEMS[Number(e.key) - 1];
          if (item) {
            e.preventDefault();
            setTab(item.id);
          }
          return;
        }
        if (e.key.toLowerCase() === "w") {
          e.preventDefault();
          getCurrentWindow().close().catch(() => {});
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleTitlebarMouseDown = (e: ReactMouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, select, textarea")) return;
    getCurrentWindow().startDragging().catch(() => {});
  };

  const handleMinimize = () => {
    getCurrentWindow().minimize().catch(() => {});
  };

  const handleClose = () => {
    getCurrentWindow().close().catch(() => {});
  };

  return (
    <main className="h-screen flex flex-col bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] overflow-hidden">
      <header
        onMouseDown={handleTitlebarMouseDown}
        className="h-9 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-[var(--color-border)] select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={aureoLogo}
            alt=""
            draggable={false}
            className="w-5 h-5 rounded-[5px] object-cover shrink-0 ring-1 ring-black/20"
          />
          <span className="text-[13px] font-semibold tracking-tight truncate">
            Aureo
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 -mr-1">
          <button
            type="button"
            onClick={handleMinimize}
            title="Perkecil"
            aria-label="Perkecil"
            className="aureo-icon-btn w-8 h-8"
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            onClick={handleClose}
            title={closeToTray ? "Tutup ke tray" : "Keluar aplikasi"}
            aria-label="Tutup"
            className="aureo-icon-btn aureo-icon-btn-danger w-8 h-8"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <aside className="w-56 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-bg-secondary)] flex flex-col min-h-0">
          <div className="px-4 pt-4 pb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <img
                src={aureoLogo}
                alt="Aureo"
                draggable={false}
                className="w-8 h-8 rounded-[9px] object-cover shrink-0 ring-1 ring-black/20"
              />
              <div className="min-w-0">
                <h1 className="text-base font-semibold tracking-tight leading-tight">
                  Aureo
                </h1>
                <p className="text-[10px] text-[var(--color-text-tertiary)] truncate">
                  Dynamic Notch &amp; Productivity
                </p>
              </div>
            </div>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-md)] text-sm transition-colors ${
                    active
                      ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)] font-medium"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-[var(--color-accent)]" />
                  )}
                  <Icon size={15} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="px-4 py-2.5 border-t border-[var(--color-border)] text-[10px] text-[var(--color-text-tertiary)] shrink-0 flex items-center justify-between gap-2">
            <span className="font-mono truncate">
              {status.ping ?? "…"} · {status.db ?? "…"}
            </span>
            <span className="font-mono shrink-0">v{appVersion || "?"}</span>
          </div>
        </aside>

        <section className="flex-1 min-w-0 overflow-y-auto">
          <div className="p-8 max-w-[1400px] mx-auto">
            <ErrorBoundary key={tab} label={`Tab ${tab}`}>
              <div className="aureo-page-enter">
                {tab === "overview" && (
                  <div className="space-y-5 max-w-4xl">
                    <PageHeader
                      title="Overview"
                      description={`Dynamic Notch aktif di bagian atas layar · ${
                        status.ping ?? "…"
                      } / ${status.db ?? "…"}`}
                    />
                    <SystemOverview />
                  </div>
                )}

                {tab === "music" && <MusicView />}
                {tab === "focus" && <FocusView />}
                {tab === "todo" && <TodoView />}
                {tab === "shelf" && <ShelfView />}
                {tab === "calendar" && <CalendarView />}
                {tab === "settings" && <SettingsView />}
              </div>
            </ErrorBoundary>
          </div>
        </section>
      </div>

      <ToastHost />
    </main>
  );
}

export default function App() {
  ensureNotchEventSync();
  const label = currentWindowLabel();

  if (label === "notch") {
    return (
      <ErrorBoundary label="Dynamic Notch">
        <NotchWindow />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary label="Main Window">
      <MainWindow />
    </ErrorBoundary>
  );
}