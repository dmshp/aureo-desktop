import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronUp,
  Pin,
  PinOff,
  Music,
  Timer,
  CheckSquare,
  FolderOpen,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useNotchStore, type NotchTab } from "../../stores/notchStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useFocusStore } from "../../stores/focusStore";
import { useMediaStore } from "../../stores/mediaStore";
import { computeRemainingMs, formatMs } from "../../lib/focus";
import { computePositionMs } from "../../lib/media";
import FocusNotchTab from "../focus/FocusNotchTab";
import TodoNotchTab from "../todo/TodoNotchTab";
import MusicNotchTab from "../music/MusicNotchTab";
import ShelfNotchTab from "../shelf/ShelfNotchTab";
import ToastHost from "../../components/ToastHost";

const TABS: { id: NotchTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "music", label: "Music", icon: Music },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "todo", label: "To-do", icon: CheckSquare },
  { id: "shelf", label: "Shelf", icon: FolderOpen },
];

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function AudioBars() {
  const bars = [0, 1, 2, 3];
  return (
    <div className="flex items-end justify-center gap-[3px] h-4">
      {bars.map((i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-[var(--color-accent)]"
          animate={{ height: ["4px", "14px", "7px", "12px", "4px"] }}
          transition={{
            duration: 0.85 + i * 0.12,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.1,
          }}
        />
      ))}
    </div>
  );
}

export default function NotchWindow() {
  const { expanded, activeTab, setExpanded, togglePinned, setActiveTab, collapse } =
    useNotchStore();
  const settings = useSettingsStore((s) => s.settings);
  const focusState = useFocusStore((s) => s.state);
  const focusNowMs = useFocusStore((s) => s.nowMs);
  const mediaState = useMediaStore((s) => s.state);
  const mediaNowMs = useMediaStore((s) => s.nowMs);
  const mediaLyrics = useMediaStore((s) => s.lyrics);
  const now = useClock();
  const hoverTimer = useRef<number | null>(null);

  const focusRemaining = computeRemainingMs(focusState, focusNowMs);
  const focusRunning = focusState?.status === "running";
  const isCompactLyrics =
    !expanded && settings.notch_lyrics_mode && !!mediaState?.available;

  // Ambil lirik saat mode lirik compact aktif & lagu diputar
  useEffect(() => {
    if (!settings.notch_lyrics_mode) return;
    if (mediaState?.available && mediaState.title) {
      useMediaStore.getState().fetchLyricsForCurrent();
    }
  }, [
    settings.notch_lyrics_mode,
    mediaState?.available,
    mediaState?.title,
    mediaState?.artist,
  ]);

  // Sinkronkan geometri saat setting / tab berubah
  useEffect(() => {
    const currentExpanded = useNotchStore.getState().expanded;
    invoke("notch_set_expanded", {
      expanded: currentExpanded,
      compactLyrics: settings.notch_lyrics_mode,
      activeTab,
    }).catch(() => {});
  }, [
    settings.notch_compact_width,
    settings.notch_compact_height,
    settings.notch_compact_lyrics_width,
    settings.notch_expanded_width,
    settings.notch_expanded_height,
    settings.notch_lyrics_height,
    settings.notch_top_offset,
    settings.notch_lyrics_mode,
    activeTab,
  ]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen("focus-completed", () => {
      const st = useNotchStore.getState();
      if (!st.expanded) st.setExpanded(true);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const compactLyricText = useMemo(() => {
    if (!mediaState?.available || !mediaState.is_playing) return null;
    const lines = mediaLyrics?.lines ?? [];
    if (lines.length === 0) return null;

    const pos =
      computePositionMs(mediaState, mediaNowMs) +
      (settings.lyrics_offset_ms ?? 0);

    let current: (typeof lines)[number] | null = null;
    for (const line of lines) {
      if (line.time_ms <= pos) current = line;
      else break;
    }
    if (!current && pos >= lines[0].time_ms) current = lines[0];
    return current?.text ?? null;
  }, [mediaState, mediaLyrics, mediaNowMs, settings.lyrics_offset_ms]);

  const clearTimer = () => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  };

  const onMouseEnter = () => {
    clearTimer();
    hoverTimer.current = window.setTimeout(() => {
      setExpanded(true);
    }, 120);
  };

  const onMouseLeave = () => {
    clearTimer();
    hoverTimer.current = window.setTimeout(() => {
      collapse();
    }, 320);
  };

  useEffect(() => () => clearTimer(), []);

  const time = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const isLight = settings.theme === "light";
  const bgAlpha = Math.max(0.75, Math.min(1, settings.notch_opacity));
  const notchBg = isLight
    ? `rgba(250, 250, 250, ${bgAlpha})`
    : `rgba(18, 18, 18, ${bgAlpha})`;
  const notchBorder = isLight ? "rgba(0, 0, 0, 0.10)" : "rgba(255, 255, 255, 0.10)";
  const notchText = isLight ? "#0a0a0a" : "#f5f5f5";
  const notchActiveBg = isLight ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.15)";
  const cardBg = isLight ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.04)";

  return (
    <div
      className="w-full h-full flex justify-center items-start select-none relative"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div
        style={{
          backgroundColor: notchBg,
          borderColor: notchBorder,
          color: notchText,
        }}
        className={`w-full h-full backdrop-blur-xl border shadow-[var(--shadow-notch)] flex flex-col overflow-hidden transition-[border-radius] duration-200 ${
          expanded ? "rounded-[22px]" : "rounded-full"
        }`}
      >
        {/* Compact bar / header */}
        <div
          className="h-[44px] shrink-0 px-4 flex items-center justify-between gap-2 cursor-pointer"
          onClick={() => setExpanded(!expanded)}
        >
          {/* Kiri */}
          {isCompactLyrics ? (
            <div className="w-4 shrink-0" />
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--color-accent)] shrink-0" />
              <span className="text-[13px] font-semibold tracking-tight shrink-0">
                Aureo
              </span>
            </div>
          )}

          {/* Tengah */}
          <div className="flex-1 flex items-center justify-center min-w-0 px-1">
            {isCompactLyrics ? (
              <div className="flex items-center gap-2 min-w-0 max-w-full">
                {mediaState?.album_art ? (
                  <img
                    src={mediaState.album_art}
                    alt=""
                    className="w-6 h-6 rounded-md object-cover shrink-0"
                  />
                ) : (
                  <Music size={14} className="opacity-60 shrink-0" />
                )}
                <span className="text-[12px] font-medium opacity-85 truncate">
                  {compactLyricText ??
                    `${mediaState?.title ?? ""}${
                      mediaState?.artist ? ` — ${mediaState.artist}` : ""
                    }`}
                </span>
              </div>
            ) : !expanded && mediaState?.available && mediaState.is_playing ? (
              <AudioBars />
            ) : null}
          </div>

          {/* Kanan */}
          <div className="flex items-center gap-2 shrink-0">
            {focusRunning && (
              <span
                style={{
                  backgroundColor: isLight
                    ? "rgba(99,102,241,0.15)"
                    : "rgba(99,102,241,0.25)",
                  color: "var(--color-accent)",
                }}
                className="text-[11px] font-mono px-1.5 py-0.5 rounded-full"
              >
                {formatMs(focusRemaining)}
              </span>
            )}

            {!isCompactLyrics && (
              <span className="text-[12px] font-mono opacity-80">{time}</span>
            )}

            <motion.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={
                settings.animations_enabled ? { duration: 0.2 } : { duration: 0 }
              }
              className="opacity-50"
            >
              <ChevronUp size={14} />
            </motion.span>
          </div>
        </div>

        {/* Expanded content */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={settings.animations_enabled ? { duration: 0.18 } : { duration: 0 }}
              className="flex-1 px-4 pb-4 flex flex-col min-h-0"
            >
              <div
                className="flex items-center gap-1 border-b pb-2 shrink-0"
                style={{ borderColor: notchBorder }}
              >
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab(id);
                    }}
                    style={{
                      backgroundColor: activeTab === id ? notchActiveBg : "transparent",
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors ${
                      activeTab === id ? "opacity-100" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}

                <div className="ml-auto">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePinned();
                    }}
                    style={{
                      backgroundColor: settings.notch_pinned ? notchActiveBg : "transparent",
                    }}
                    className="p-1.5 rounded-lg opacity-70 hover:opacity-100 transition-colors"
                    title={settings.notch_pinned ? "Unpin" : "Pin"}
                  >
                    {settings.notch_pinned ? <PinOff size={13} /> : <Pin size={13} />}
                  </button>
                </div>
              </div>

              <div className="flex-1 pt-3 min-h-0 overflow-hidden">
                <div
                  className="h-full rounded-[14px] border p-3 min-h-0 overflow-y-auto pr-2"
                  style={{
                    backgroundColor: cardBg,
                    borderColor: notchBorder,
                  }}
                >
                  {activeTab === "music" && <MusicNotchTab />}
                  {activeTab === "focus" && <FocusNotchTab />}
                  {activeTab === "todo" && <TodoNotchTab />}
                  {activeTab === "shelf" && <ShelfNotchTab />}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {expanded && <ToastHost compact />}
    </div>
  );
}