import { useEffect, useMemo } from "react";
import { Play, Pause, SkipBack, SkipForward, Music2 } from "lucide-react";
import { useMediaStore } from "../../stores/mediaStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { computePositionMs, formatTrackTime } from "../../lib/media";

export default function MusicNotchTab() {
  const { state, lyrics, nowMs, control, fetchLyricsForCurrent } = useMediaStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");

  useEffect(() => {
    if (state?.available && state.title) {
      fetchLyricsForCurrent();
    }
  }, [state?.title, state?.artist, state?.available]);

  const position = computePositionMs(state, nowMs);
  const duration = state?.duration_ms ?? 0;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;

  const activeLine = useMemo(() => {
    if (!lyrics?.lines?.length) return null;
    let current = null;
    for (const line of lyrics.lines) {
      if (line.time_ms <= position) current = line;
      else break;
    }
    if (!current && lyrics.lines.length > 0) {
      return lyrics.lines[0];
    }
    return current;
  }, [lyrics, position]);

  const borderColor = isLight ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.12)";
  const mutedBg = isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.07)";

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
    <div className="h-full flex flex-col justify-between gap-2 min-h-0">
      {/* Top: track info + controls */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          style={{ backgroundColor: mutedBg, borderColor }}
          className="w-10 h-10 rounded-lg overflow-hidden border flex items-center justify-center shrink-0"
        >
          {state.album_art ? (
            <img src={state.album_art} alt="" className="w-full h-full object-cover" />
          ) : (
            <Music2 size={16} className="opacity-50" />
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
        </div>
      </div>

      {/* Progress bar */}
      <div>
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

      {/* Active lyric line */}
      <div
        style={{ backgroundColor: mutedBg, borderColor }}
        className="rounded-lg border px-2.5 py-1.5 min-h-[34px] flex items-center justify-center text-center"
      >
        {activeLine ? (
          <p className="text-[11px] font-medium truncate w-full">{activeLine.text}</p>
        ) : (
          <p className="text-[10px] opacity-50 truncate w-full">
            {lyrics?.found ? "Menunggu lirik…" : "Lirik tidak tersedia"}
          </p>
        )}
      </div>
    </div>
  );
}