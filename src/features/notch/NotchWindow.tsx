import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Pin,
  PinOff,
  Music,
  Timer,
  CheckSquare,
  FolderOpen,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useNotchStore, type NotchTab } from "../../stores/notchStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useFocusStore } from "../../stores/focusStore";
import { useMediaStore } from "../../stores/mediaStore";
import { useShelfStore } from "../../stores/shelfStore";
import { computeRemainingMs, formatMs } from "../../lib/focus";
import { computePositionMs } from "../../lib/media";
import FocusNotchTab from "../focus/FocusNotchTab";
import TodoNotchTab from "../todo/TodoNotchTab";
import MusicNotchTab from "../music/MusicNotchTab";
import ShelfNotchTab from "../shelf/ShelfNotchTab";
import ToastHost from "../../components/ToastHost";
import aureoLogo from "../../assets/aureo-logo.png";

const TABS: {
  id: NotchTab;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}[] = [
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

function AudioBars({ animated }: { animated: boolean }) {
  const bars = [0, 1, 2, 3, 4];
  const staticHeights = [6, 12, 16, 10, 7];

  return (
    <div className="flex items-end justify-center gap-[3px] h-[18px]">
      {bars.map((i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-[var(--color-accent)]"
          style={{ opacity: 0.9 - i * 0.08 }}
          animate={
            animated
              ? { height: ["4px", "15px", "7px", "13px", "4px"] }
              : { height: `${staticHeights[i]}px` }
          }
          transition={
            animated
              ? {
                  duration: 0.9 + i * 0.11,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: i * 0.09,
                }
              : { duration: 0 }
          }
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
  const [isDragOver, setIsDragOver] = useState(false);

  const [dims, setDims] = useState({
    w: typeof window !== "undefined" ? window.innerWidth : 280,
    h: typeof window !== "undefined" ? window.innerHeight : 44,
  });

  useEffect(() => {
    const update = () =>
      setDims({
        w: window.innerWidth,
        h: window.innerHeight,
      });
    window.addEventListener("resize", update);
    update();
    return () => window.removeEventListener("resize", update);
  }, [
    expanded,
    activeTab,
    settings.notch_top_offset,
    settings.notch_compact_width,
    settings.notch_compact_lyrics_width,
    settings.notch_expanded_width,
    settings.notch_lyrics_height,
    settings.notch_lyrics_mode,
    settings.notch_corner_radius,
    settings.notch_docked_flare,
  ]);

  const focusRemaining = computeRemainingMs(focusState, focusNowMs);
  const focusRunning = focusState?.status === "running";

  const isCompactLyrics =
    !expanded && settings.notch_lyrics_mode && !!mediaState?.available;

  // Ambil lirik saat mode lirik compact aktif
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
    settings.notch_corner_radius,
    settings.notch_docked_flare,
    settings.notch_horizontal_align,
  ]);

  // Auto-expand saat timer fokus selesai
  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen("focus-completed", () => {
      const st = useNotchStore.getState();
      if (!st.expanded) {
        void st.setExpanded(true);
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Auto-collapse saat window kehilangan fokus (kecuali sedang dipin)
  useEffect(() => {
    let unlisten: (() => void) | null = null;

    getCurrentWindow()
      .onFocusChanged(({ payload: focused }) => {
        if (!focused) {
          const pinned = useSettingsStore.getState().settings.notch_pinned;
          if (!pinned) {
            void useNotchStore.getState().collapse();
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Drag file dari Explorer ke atas pill Notch → expand & buka tab Shelf
  useEffect(() => {
    let unlisten: (() => void) | null = null;

    getCurrentWebviewWindow()
      .onDragDropEvent((event) => {
        const p = event.payload;
        if (p.type === "enter" || p.type === "over") {
          setIsDragOver(true);
          const st = useNotchStore.getState();
          if (!st.expanded) void st.setExpanded(true);
          if (st.activeTab !== "shelf") st.setActiveTab("shelf");
        } else if (p.type === "leave") {
          setIsDragOver(false);
        } else if (p.type === "drop") {
          setIsDragOver(false);
          const paths = p.paths ?? [];
          if (paths.length > 0) {
            void useShelfStore.getState().addPaths(paths, null);
          }
          const st = useNotchStore.getState();
          if (!st.expanded) void st.setExpanded(true);
          if (st.activeTab !== "shelf") st.setActiveTab("shelf");
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Shortcut keyboard saat Notch expanded
  useEffect(() => {
    if (!expanded) return;

    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) {
        if (e.key === "Escape") {
          (e.target as HTMLElement).blur();
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        void collapse();
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const ids = TABS.map((t) => t.id);
        const currentIdx = ids.indexOf(activeTab);
        const dir = e.shiftKey ? -1 : 1;
        const nextIdx = (currentIdx + dir + ids.length) % ids.length;
        setActiveTab(ids[nextIdx]);
        return;
      }

      if (e.key >= "1" && e.key <= "4") {
        const idx = Number(e.key) - 1;
        const tab = TABS[idx];
        if (tab) {
          e.preventDefault();
          setActiveTab(tab.id);
        }
        return;
      }

      if (e.key === " " && activeTab === "music") {
        const media = useMediaStore.getState().state;
        if (media?.available) {
          e.preventDefault();
          void useMediaStore.getState().control("toggle");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, activeTab, collapse, setActiveTab]);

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

  const dateLabel = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const isLight = settings.theme === "light";
  const bgAlpha = Math.max(0.75, Math.min(1, settings.notch_opacity));

  const notchBg = isLight
    ? `rgba(252, 249, 236, ${bgAlpha})`
    : `rgba(8, 11, 28, ${bgAlpha})`;
  const notchBorder = isLight
    ? "rgba(0, 16, 91, 0.14)"
    : "rgba(201, 181, 224, 0.18)";
  const notchText = isLight ? "#00105b" : "#fcf9ec";

  const tabActiveBg = isLight
    ? "rgba(96, 97, 182, 0.14)"
    : "rgba(96, 97, 182, 0.30)";
  const tabActiveBorder = isLight
    ? "rgba(96, 97, 182, 0.35)"
    : "rgba(201, 181, 224, 0.28)";
  const tabHoverBg = isLight
    ? "rgba(0, 16, 91, 0.06)"
    : "rgba(255, 255, 255, 0.06)";

  const cardBg = isLight
    ? "rgba(0, 16, 91, 0.03)"
    : "rgba(201, 181, 224, 0.05)";
  const cardBorder = isLight
    ? "rgba(0, 16, 91, 0.09)"
    : "rgba(201, 181, 224, 0.12)";

  const notchInnerHighlight = isLight
    ? "inset 0 1px 0 rgba(255, 255, 255, 0.7)"
    : "inset 0 1px 0 rgba(201, 181, 224, 0.14)";

  const isDocked = settings.notch_top_offset <= 2;
  const F = Math.max(
    0,
    Math.min(28, settings.notch_docked_flare ?? 12)
  );
  const R = Math.max(
    8,
    Math.min(36, settings.notch_corner_radius ?? 22)
  );
  const W = Math.max(dims.w, 100);
  const H = Math.max(dims.h, 32);
  const bottomStraightY = Math.max(F, H - R);

  const dockedPath =
    F <= 0
      ? `M 0 0 L ${W} 0 L ${W} ${Math.max(0, H - R)} A ${R} ${R} 0 0 1 ${Math.max(
          0,
          W - R
        )} ${H} L ${Math.min(W, R)} ${H} A ${R} ${R} 0 0 1 0 ${Math.max(
          0,
          H - R
        )} Z`
      : `M 0 0 L ${W} 0 C ${W - F * 0.552} 0 ${W - F} ${F * 0.448} ${W - F} ${F} L ${
          W - F
        } ${bottomStraightY} A ${R} ${R} 0 0 1 ${Math.max(
          F,
          W - F - R
        )} ${H} L ${Math.min(W - F, F + R)} ${H} A ${R} ${R} 0 0 1 ${F} ${bottomStraightY} L ${F} ${F} C ${F} ${
          F * 0.448
        } ${F * 0.552} 0 0 0 Z`;

  const content = (
    <>
      {/* Compact bar / header */}
      <div
        className="h-[44px] shrink-0 px-4 flex items-center justify-between gap-2 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        {isCompactLyrics ? (
          <div className="w-4 shrink-0" />
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <img
              src={aureoLogo}
              alt=""
              className="w-[18px] h-[18px] rounded-[5px] object-cover shrink-0 ring-1 ring-black/20"
            />
            <span className="text-[13px] font-semibold tracking-tight shrink-0">
              Aureo
            </span>
          </div>
        )}

        <div className="flex-1 flex items-center justify-center min-w-0 px-1">
          {isCompactLyrics ? (
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              {mediaState?.album_art ? (
                <img
                  src={mediaState.album_art}
                  alt=""
                  className="w-6 h-6 rounded-md object-cover shrink-0 ring-1 ring-black/15"
                />
              ) : (
                <div
                  className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border"
                  style={{ backgroundColor: cardBg, borderColor: cardBorder }}
                >
                  <Music size={13} style={{ opacity: 0.65 }} />
                </div>
              )}
              <span
                className="text-[12px] font-medium truncate"
                style={{ opacity: 0.88 }}
              >
                {compactLyricText ??
                  `${mediaState?.title ?? ""}${
                    mediaState?.artist ? ` — ${mediaState.artist}` : ""
                  }`}
              </span>
            </div>
          ) : !expanded && mediaState?.available && mediaState.is_playing ? (
            <AudioBars animated={settings.animations_enabled} />
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {focusRunning && (
            <span
              style={{
                backgroundColor: isLight
                  ? "rgba(96, 97, 182, 0.14)"
                  : "rgba(96, 97, 182, 0.28)",
                borderColor: isLight
                  ? "rgba(96, 97, 182, 0.30)"
                  : "rgba(201, 181, 224, 0.24)",
                color: isLight ? "#00105b" : "#fcf9ec",
              }}
              className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full border"
            >
              {formatMs(focusRemaining)}
            </span>
          )}

          {!isCompactLyrics && (
            <span
              className={`${
                expanded ? "text-[11px]" : "text-[12px]"
              } font-mono tabular-nums whitespace-nowrap`}
              style={{ opacity: 0.82 }}
              title={now.toLocaleString("id-ID")}
            >
              {expanded ? `${dateLabel} · ${time}` : time}
            </span>
          )}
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
            transition={
              settings.animations_enabled ? { duration: 0.18 } : { duration: 0 }
            }
            className="flex-1 px-4 pb-4 flex flex-col min-h-0"
          >
            <div
              className="flex items-center gap-1 border-b pb-2.5 shrink-0"
              style={{ borderColor: notchBorder }}
            >
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab(id);
                    }}
                    style={
                      active
                        ? {
                            backgroundColor: tabActiveBg,
                            borderColor: tabActiveBorder,
                          }
                        : {
                            backgroundColor: "transparent",
                            borderColor: "transparent",
                          }
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium border transition-all duration-150 ${
                      active ? "opacity-100" : "opacity-65 hover:opacity-100"
                    }`}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = tabHoverBg;
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = "transparent";
                    }}
                  >
                    <Icon size={13} strokeWidth={active ? 2.2 : 1.8} />
                    {label}
                  </button>
                );
              })}

              <div className="ml-auto">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinned();
                  }}
                  style={
                    settings.notch_pinned
                      ? {
                          backgroundColor: tabActiveBg,
                          borderColor: tabActiveBorder,
                          color: isLight ? "#6061b6" : "#c9b5e0",
                        }
                      : {
                          backgroundColor: "transparent",
                          borderColor: "transparent",
                        }
                  }
                  className="p-1.5 rounded-lg border opacity-75 hover:opacity-100 transition-all"
                  title={settings.notch_pinned ? "Unpin" : "Pin"}
                >
                  {settings.notch_pinned ? (
                    <PinOff size={13} />
                  ) : (
                    <Pin size={13} />
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 pt-3 min-h-0 overflow-hidden">
              <div
                className="h-full rounded-[16px] border p-3.5 min-h-0 overflow-y-auto pr-2"
                style={{
                  backgroundColor: cardBg,
                  borderColor: cardBorder,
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
    </>
  );

  return (
    <div
      className="w-full h-full flex justify-center items-start select-none relative"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {isDocked ? (
        <>
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
          >
            <defs>
              <filter
                id="docked-shadow"
                x="-20%"
                y="-20%"
                width="140%"
                height="160%"
              >
                <feDropShadow
                  dx="0"
                  dy={isLight ? "4" : "6"}
                  stdDeviation={isLight ? "8" : "10"}
                  floodColor={isLight ? "#00105b" : "#000000"}
                  floodOpacity={isLight ? "0.18" : "0.5"}
                />
              </filter>
            </defs>
            <path
              d={dockedPath}
              fill={notchBg}
              stroke={isDragOver ? "var(--color-accent)" : notchBorder}
              strokeWidth={isDragOver ? 1.8 : 1}
              filter="url(#docked-shadow)"
            />
          </svg>

          {isDragOver && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                borderBottomLeftRadius: R,
                borderBottomRightRadius: R,
                background:
                  "linear-gradient(180deg, rgba(96,97,182,0.14) 0%, rgba(96,97,182,0.03) 100%)",
              }}
            />
          )}

          <div
            className="relative z-10 w-full h-full flex flex-col overflow-hidden"
            style={{
              paddingLeft: F,
              paddingRight: F,
              color: notchText,
            }}
          >
            {content}
          </div>
        </>
      ) : (
        <div
          style={{
            backgroundColor: notchBg,
            borderColor: isDragOver ? "var(--color-accent)" : notchBorder,
            color: notchText,
            boxShadow: isDragOver
              ? "0 0 0 1.5px var(--color-accent), var(--shadow-notch)"
              : `var(--shadow-notch), ${notchInnerHighlight}`,
            borderRadius: expanded ? `${R}px` : undefined,
          }}
          className={`w-full h-full backdrop-blur-xl border flex flex-col overflow-hidden transition-[border-radius,box-shadow,border-color] duration-200 ${
            expanded ? "" : "rounded-full"
          }`}
        >
        {content}
        </div>
      )}

      {expanded && <ToastHost compact />}
    </div>
  );
}