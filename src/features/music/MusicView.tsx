import { useEffect, useMemo, useRef } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Music2,
  RefreshCw,
  Clock,
} from "lucide-react";
import { useMediaStore } from "../../stores/mediaStore";
import { computePositionMs, formatTrackTime } from "../../lib/media";

export default function MusicView() {
  const {
    state,
    lyrics,
    lyricsLoading,
    history,
    nowMs,
    control,
    seek,
    fetchLyricsForCurrent,
    refreshHistory,
  } = useMediaStore();

  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (state?.available && state.title) {
      fetchLyricsForCurrent();
    }
  }, [state?.title, state?.artist, state?.available]);

  useEffect(() => {
    refreshHistory();
  }, []);

  const position = computePositionMs(state, nowMs);
  const duration = state?.duration_ms ?? 0;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;

  const activeIndex = useMemo(() => {
    if (!lyrics?.lines?.length) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].time_ms <= position) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, position]);

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [activeIndex]);

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seek(Math.round(ratio * duration));
  };

  return (
    <div className="max-w-5xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Music Player</h2>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Terhubung ke Windows Media Session (SMTC) — kontrol Spotify, YouTube, VLC, dan pemutar lain yang didukung.
          </p>
        </div>
        <button
          onClick={() => fetchLyricsForCurrent(true)}
          className="flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1.5 text-xs transition-colors"
        >
          <RefreshCw size={13} className={lyricsLoading ? "animate-spin" : ""} />
          Muat ulang lirik
        </button>
      </div>

      {/* Now playing + controls */}
      <section className="mt-6 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Album art */}
          <div className="w-28 h-28 rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] flex items-center justify-center shrink-0">
            {state?.album_art ? (
              <img
                src={state.album_art}
                alt="Album art"
                className="w-full h-full object-cover"
              />
            ) : (
              <Music2 size={36} className="text-[var(--color-text-tertiary)]" />
            )}
          </div>

          <div className="flex-1 min-w-0 text-center sm:text-left">
            <p className="text-lg font-semibold truncate">
              {state?.available && state.title ? state.title : "Tidak ada media aktif"}
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] truncate mt-0.5">
              {state?.available
                ? `${state.artist ?? "Artis tidak dikenal"}${
                    state.album ? ` · ${state.album}` : ""
                  }`
                : "Putar lagu di Spotify, YouTube, VLC, atau aplikasi lain yang mendukung Windows Media Session."}
            </p>
            {state?.source_app && (
              <p className="text-[11px] text-[var(--color-text-tertiary)] mt-1">
                Sumber: {state.source_app}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => control("prev")}
              disabled={!state?.available}
              className="p-2.5 rounded-full border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40 transition-colors"
              title="Sebelumnya"
            >
              <SkipBack size={18} />
            </button>
            <button
              onClick={() => control("toggle")}
              disabled={!state?.available}
              className="p-3.5 rounded-full bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-40 text-white transition-colors"
              title={state?.is_playing ? "Jeda" : "Putar"}
            >
              {state?.is_playing ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <button
              onClick={() => control("next")}
              disabled={!state?.available}
              className="p-2.5 rounded-full border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40 transition-colors"
              title="Berikutnya"
            >
              <SkipForward size={18} />
            </button>
          </div>
        </div>

        {/* Progress */}
        <div className="mt-5">
          <div
            onClick={handleSeekClick}
            className="h-2 rounded-full bg-[var(--color-border)] overflow-hidden cursor-pointer"
            title="Klik untuk seek"
          >
            <div
              className="h-full bg-[var(--color-accent)] rounded-full transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-[var(--color-text-tertiary)] mt-1.5">
            <span>{formatTrackTime(position)}</span>
            <span>{duration > 0 ? formatTrackTime(duration) : "--:--"}</span>
          </div>
        </div>
      </section>

      {/* Lyrics */}
      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)]">
            Lyrics
          </h3>
          {lyrics && (
            <span className="text-[11px] text-[var(--color-text-tertiary)]">
              {lyrics.source}
              {lyrics.synced ? " · sinkron" : ""}
            </span>
          )}
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto pr-2 space-y-2">
          {lyricsLoading && (
            <p className="text-sm text-[var(--color-text-secondary)]">
              Mencari lirik…
            </p>
          )}

          {!lyricsLoading && lyrics && lyrics.found && lyrics.lines.length > 0 && (
            <>
              {lyrics.lines.map((line, i) => (
                <div
                  key={`${i}-${line.time_ms}`}
                  ref={i === activeIndex ? activeLineRef : undefined}
                  className={`text-base leading-relaxed transition-colors duration-200 ${
                    i === activeIndex
                      ? "text-[var(--color-text-primary)] font-semibold"
                      : "text-[var(--color-text-tertiary)]"
                  }`}
                >
                  {line.text}
                </div>
              ))}
            </>
          )}

          {!lyricsLoading && (!lyrics || !lyrics.found) && (
            <p className="text-sm text-[var(--color-text-tertiary)]">
              Lirik tidak ditemukan untuk lagu ini. Anda bisa menaruh file{" "}
              <code className="font-mono text-xs">
                judul-artis.lrc
              </code>{" "}
              di folder <code className="font-mono text-xs">AppData/com.aureo-desktop/lyrics/</code> untuk override lokal.
            </p>
          )}
        </div>
      </section>

      {/* History */}
      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6">
        <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
          <Clock size={13} /> Riwayat Lagu
        </h3>
        <div className="mt-3 space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {history.length === 0 && (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Belum ada riwayat pemutaran.
            </p>
          )}
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between gap-3 text-xs py-1.5 px-2.5 rounded-[var(--radius-md)] bg-[var(--color-bg-tertiary)]"
            >
              <div className="min-w-0">
                <span className="font-medium">{h.title ?? "Tanpa judul"}</span>
                {h.artist && (
                  <span className="text-[var(--color-text-secondary)]">
                    {" "}— {h.artist}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono text-[var(--color-text-tertiary)] shrink-0">
                {h.played_at}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}