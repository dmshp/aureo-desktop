import { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Music2,
  RefreshCw,
  Clock,
  Headphones,
  Trophy,
} from "lucide-react";
import { useMediaStore } from "../../stores/mediaStore";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  computePositionMs,
  formatTrackTime,
  musicDashboardGet,
  type MusicDashboard,
} from "../../lib/media";

type RangeKey = "today" | "week" | "month" | "custom";

const RANGE_LABELS: { id: RangeKey; label: string }[] = [
  { id: "today", label: "Hari ini" },
  { id: "week", label: "Minggu ini" },
  { id: "month", label: "Bulan ini" },
  { id: "custom", label: "Custom" },
];

function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatListening(ms: number): string {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} menit`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} jam` : `${h} jam ${m} menit`;
}

export default function MusicView() {
  const {
    state,
    lyrics,
    lyricsLoading,
    nowMs,
    control,
    seek,
    fetchLyricsForCurrent,
  } = useMediaStore();

  const lyricsOffsetMs = useSettingsStore((s) => s.settings.lyrics_offset_ms);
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

  // Scroll hanya di dalam kontainer lirik
  useEffect(() => {
    const container = lyricsContainerRef.current;
    const activeEl = activeLineRef.current;
    if (!container || !activeEl || !container.contains(activeEl)) return;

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

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seek(Math.round(ratio * duration));
  };

  // --- Dashboard state ---
  const [range, setRange] = useState<RangeKey>("today");
  const todayStr = toDateInput(new Date());
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const [fromDate, setFromDate] = useState(toDateInput(weekAgo));
  const [toDate, setToDate] = useState(todayStr);
  const [dashboard, setDashboard] = useState<MusicDashboard | null>(null);
  const [dashLoading, setDashLoading] = useState(false);

  const customRangeReversed = range === "custom" && fromDate > toDate;

  const loadDashboard = async () => {
    setDashLoading(true);
    try {
      const effectiveFrom = fromDate <= toDate ? fromDate : toDate;
      const effectiveTo = fromDate <= toDate ? toDate : fromDate;

      const data = await musicDashboardGet({
        range,
        from: range === "custom" ? effectiveFrom : null,
        to: range === "custom" ? effectiveTo : null,
      });
      setDashboard(data);
    } catch (e) {
      console.error("musicDashboardGet failed:", e);
    } finally {
      setDashLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, fromDate, toDate]);

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.title, state?.artist, state?.is_playing]);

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

        <div
          ref={lyricsContainerRef}
          style={{ overflowAnchor: "none" }}
          className="mt-4 max-h-80 overflow-y-auto pr-2 space-y-2"
        >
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
              <code className="font-mono text-xs">judul-artis.lrc</code> di folder{" "}
              <code className="font-mono text-xs">
                AppData/com.aureo.desktop/lyrics/
              </code>{" "}
              untuk override lokal.
            </p>
          )}
        </div>
      </section>

      {/* Listening Dashboard */}
      <section className="mt-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
            <Clock size={13} /> Listening Dashboard
          </h3>

          <div className="flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            {RANGE_LABELS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`px-3 py-1.5 text-xs transition-colors ${
                  range === r.id
                    ? "bg-[var(--color-accent)] text-white"
                    : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {range === "custom" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <span>Dari</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-1 text-xs outline-none focus:border-[var(--color-accent)]"
            />
            <span>sampai</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-1 text-xs outline-none focus:border-[var(--color-accent)]"
            />
            <button
              type="button"
              onClick={loadDashboard}
              disabled={dashLoading}
              className="flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1 text-xs transition-colors"
            >
              <RefreshCw size={11} className={dashLoading ? "animate-spin" : ""} />
              Terapkan
            </button>

            {customRangeReversed && (
              <span className="text-[11px] text-[var(--color-warning)]">
                Tanggal ditukar otomatis (Dari &gt; Sampai)
              </span>
            )}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5">
              <Headphones size={12} /> Total mendengarkan
            </p>
            <p className="text-xl font-semibold mt-1">
              {dashLoading && !dashboard
                ? "…"
                : formatListening(dashboard?.total_ms ?? 0)}
            </p>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)]">
              Total diputar
            </p>
            <p className="text-xl font-semibold mt-1">
              {dashboard?.total_plays ?? 0}x
            </p>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)]">
              Lagu berbeda
            </p>
            <p className="text-xl font-semibold mt-1">
              {dashboard?.unique_songs ?? 0}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)] flex items-center gap-1.5 mb-2">
            <Trophy size={12} /> Top 3 Lagu
          </p>

          {dashboard && dashboard.top_songs.length === 0 && (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Belum ada data mendengarkan pada periode ini.
            </p>
          )}

          {dashboard && dashboard.top_songs.length > 0 && (
            <div className="space-y-2">
              {dashboard.top_songs.map((song, idx) => (
                <div
                  key={`${song.title}-${song.artist}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        idx === 0
                          ? "bg-[var(--color-accent)] text-white"
                          : "bg-[var(--color-bg-hover)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{song.title}</p>
                      <p className="text-[11px] text-[var(--color-text-secondary)] truncate">
                        {song.artist ?? "Artis tidak dikenal"}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono text-[var(--color-text-primary)]">
                      {formatListening(song.total_ms)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}