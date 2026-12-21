import { useEffect, useMemo, useRef } from "react";
import { Play, Pause, SkipBack, SkipForward, Music2, AlignLeft } from "lucide-react";
import { useMediaStore } from "../../stores/mediaStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { computePositionMs, formatTrackTime } from "../../lib/media";

export default function MusicNotchTab() {
  const { state, lyrics, nowMs, control, fetchLyricsForCurrent } = useMediaStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");
  const lyricsMode = useSettingsStore((s) => s.settings.notch_lyrics_mode);
  const lyricsOffsetMs = useSettingsStore((s) => s.settings.lyrics_offset_ms);
  const setSetting = useSettingsStore((s) => s.set);

  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (state?.available && state.title) {
      fetchLyricsForCurrent();
    }
  }, [state?.title, state?.artist, state?.available]);

  const position = computePositionMs(state, nowMs);
  const duration = state?.duration_ms ?? 0;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;

  const activeIndex = useMemo(() => {
    if (!lyrics?.lines?.length) return -1;
    const pos = position + lyricsOffsetMs;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].time_ms <= pos) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, position, lyricsOffsetMs]);

  // Scroll hanya di dalam kontainer lirik, bukan window utama
  useEffect(() => {
    const container = lyricsContainerRef.current;
    const activeEl = activeLineRef.current;
    if (!container || !activeEl) return;

    const cRect = container.getBoundingClientRect();
    const eRect = activeEl.getBoundingClientRect();

    const relativeTop = eRect.top - cRect.top + container.scrollTop;
    const target =
      relativeTop - container.clientHeight / 2 + activeEl.clientHeight / 2;

    container.scrollTo({
      top: Math.max(0, target),
      behavior: "smooth",
    });
  }, [activeIndex]);

  const borderColor = isLight
    ? "rgba(0, 16, 91, 0.12)"
    : "rgba(201, 181, 224, 0.14)";
  const mutedBg = isLight
    ? "rgba(0, 16, 91, 0.05)"
    : "rgba(201, 181, 224, 0.08)";

  if (!state?.available) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center opacity-60">
        <Music2 size={20} className="mb-1.5" />
        <p className="text-[12px]">Tidak ada media aktif</p>
        <p className="text-[10px] opacity-70 mt-0.5">
          Putar lagu di aplikasi media Windows
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-2 min-h-0">
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <div
          style={{ backgroundColor: mutedBg, borderColor }}
          className="w-9 h-9 rounded-lg overflow-hidden border flex items-center justify-center shrink-0"
        >
          {state.album_art ? (
            <img src={state.album_art} alt="" className="w-full h-full object-cover" />
          ) : (
            <Music2 size={15} className="opacity-50" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium truncate leading-tight">
            {state.title}
          </p>
          <p className="text-[10px] opacity-60 truncate mt-0.5">
            {state.artist ?? "Artis tidak dikenal"}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => control("prev")}
            className="p-1.5 rounded-md opacity-70 hover:opacity-100"
            title="Sebelumnya"
          >
            <SkipBack size={13} />
          </button>
          <button
            onClick={() => control("toggle")}
            style={{ backgroundColor: "var(--color-accent)" }}
            className="p-1.5 rounded-full text-white"
            title={state.is_playing ? "Jeda" : "Putar"}
          >
            {state.is_playing ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            onClick={() => control("next")}
            className="p-1.5 rounded-md opacity-70 hover:opacity-100"
            title="Berikutnya"
          >
            <SkipForward size={13} />
          </button>
          <button
            onClick={() => setSetting("notch_lyrics_mode", !lyricsMode)}
            style={{
              backgroundColor: lyricsMode ? "var(--color-accent)" : mutedBg,
              borderColor,
              color: lyricsMode ? "#ffffff" : undefined,
            }}
            className="p-1.5 rounded-md border opacity-90 hover:opacity-100 ml-0.5"
            title={
              lyricsMode
                ? "Mode lirik compact bar: ON — klik untuk mematikan (cover + lirik di compact bar)"
                : "Mode lirik compact bar: OFF — klik untuk mengaktifkan (cover + lirik di compact bar)"
            }
          >
            <AlignLeft size={13} />
          </button>
        </div>
      </div>

      <div className="shrink-0">
        <div
          style={{ backgroundColor: mutedBg }}
          className="h-1 w-full rounded-full overflow-hidden"
        >
          <div
            style={{ width: `${pct}%`, backgroundColor: "var(--color-accent)" }}
            className="h-full rounded-full transition-[width] duration-200"
          />
        </div>
        <div className="flex justify-between text-[9px] font-mono opacity-55 mt-0.5">
          <span>{formatTrackTime(position)}</span>
          <span>{duration > 0 ? formatTrackTime(duration) : "--:--"}</span>
        </div>
      </div>

      {/* Kontainer lirik yang di-scroll secara internal */}
      <div
        ref={lyricsContainerRef}
        className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5"
      >
        {lyrics?.found && lyrics.lines.length > 0 ? (
          lyrics.lines.map((line, i) => (
            <div
              key={`${i}-${line.time_ms}`}
              ref={i === activeIndex ? activeLineRef : undefined}
              className={`text-[12px] leading-snug transition-colors ${
                i === activeIndex ? "opacity-100 font-semibold" : "opacity-50"
              }`}
            >
              {line.text}
            </div>
          ))
        ) : (
          <div className="h-full flex items-center justify-center text-center">
            <p className="text-[10px] opacity-50">Lirik tidak tersedia</p>
          </div>
        )}
      </div>
    </div>
  );
}