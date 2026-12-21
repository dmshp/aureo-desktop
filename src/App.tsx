import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Music2, Timer, CheckSquare, FolderOpen, Calendar } from "lucide-react";
import { ping, dbHealth } from "./lib/tauri";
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
import { ensureNotchEventSync } from "./stores/notchStore";
import { useToastStore } from "./stores/toastStore";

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

function MainWindow() {
  const [status, setStatus] = useState<Status>({});
  const [tab, setTab] = useState<MainTab>("overview");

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
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen<string>("navigate-tab", (e) => {
      if (e.payload) setTab(e.payload as MainTab);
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

  return (
    <main className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]">
      <header className="px-8 pt-6 pb-4 flex items-center gap-6 border-b border-[var(--color-border)]">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Aureo</h1>
          <p className="text-xs text-[var(--color-text-tertiary)]">
            Dynamic Notch & Productivity
          </p>
        </div>

        <nav className="flex items-center gap-1 ml-4 flex-wrap">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "music", label: "Music", icon: Music2 },
              { id: "focus", label: "Focus", icon: Timer },
              { id: "todo", label: "To-do", icon: CheckSquare },
              { id: "shelf", label: "Shelf", icon: FolderOpen },
              { id: "calendar", label: "Calendar", icon: Calendar },
              { id: "settings", label: "Settings" },
            ] as {
              id: MainTab;
              label: string;
              icon?: React.ComponentType<{ size?: number }>;
            }[]
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] text-sm transition-colors ${
                  tab === t.id
                    ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
                }`}
              >
                {Icon && <Icon size={14} />}
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="p-8">
        <ErrorBoundary key={tab} label={`Tab ${tab}`}>
          {tab === "overview" && (
            <div className="space-y-5">
              <div className="flex items-center justify-between max-w-4xl">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight">Overview</h2>
                  <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                    Dynamic Notch aktif di bagian atas layar ·{" "}
                    <span className="font-mono">
                      {status.ping ?? "…"} / {status.db ?? "…"}
                    </span>
                  </p>
                </div>
              </div>
              <SystemOverview />
            </div>
          )}

          {tab === "music" && <MusicView />}
          {tab === "focus" && <FocusView />}
          {tab === "todo" && <TodoView />}
          {tab === "shelf" && <ShelfView />}
          {tab === "calendar" && <CalendarView />}
          {tab === "settings" && <SettingsView />}
        </ErrorBoundary>
      </div>

      <ToastHost />
    </main>
  );
}

export default function App() {
  ensureNotchEventSync();
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen("database-restored", () => {
      if (currentWindowLabel() === "notch") {
        window.location.reload();
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);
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