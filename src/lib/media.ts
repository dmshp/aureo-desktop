import { invoke } from "@tauri-apps/api/core";

export interface MediaState {
  available: boolean;
  title: string | null;
  artist: string | null;
  album: string | null;
  duration_ms: number | null;
  position_ms: number;
  position_updated_at_ms: number;
  is_playing: boolean;
  album_art: string | null;
  source_app: string | null;
}

export interface MusicHistoryItem {
  id: number;
  title: string | null;
  artist: string | null;
  album: string | null;
  played_at: string;
}

export interface MusicDashboardTopSong {
  title: string;
  artist: string | null;
  album: string | null;
  play_count: number;
  total_ms: number;
}

export interface MusicDashboard {
  total_ms: number;
  total_plays: number;
  unique_songs: number;
  top_songs: MusicDashboardTopSong[];
}

export interface LyricLine {
  time_ms: number;
  text: string;
}

export interface LyricsData {
  found: boolean;
  synced: boolean;
  source: string;
  track_name: string | null;
  artist_name: string | null;
  lines: LyricLine[];
  plain: string | null;
}

export const mediaGetState = () => invoke<MediaState>("media_get_state");
export const mediaControl = (action: "play" | "pause" | "toggle" | "next" | "prev") =>
  invoke<void>("media_control", { action });
export const mediaSeek = (positionMs: number) =>
  invoke<void>("media_seek", { positionMs });
export const mediaGetHistory = () => invoke<MusicHistoryItem[]>("media_get_history");
export const lyricsFetch = (input: {
  title: string;
  artist: string;
  album?: string | null;
  durationMs?: number | null;
}) =>
  invoke<LyricsData>("lyrics_fetch", {
    title: input.title,
    artist: input.artist,
    album: input.album ?? null,
    durationMs: input.durationMs ?? null,
  });

export function computePositionMs(state: MediaState | null, nowMs: number): number {
  if (!state) return 0;
  if (!state.is_playing) return state.position_ms;
  const elapsed = Math.max(0, nowMs - state.position_updated_at_ms);
  const pos = state.position_ms + elapsed;
  if (state.duration_ms && state.duration_ms > 0) {
    return Math.min(state.duration_ms, pos);
  }
  return pos;
}

export function formatTrackTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const musicDashboardGet = (input: {
  range: "today" | "week" | "month" | "all" | "custom";
  from?: string | null;
  to?: string | null;
}) =>
  invoke<MusicDashboard>("music_dashboard_get", {
    range: input.range,
    from: input.from ?? null,
    to: input.to ?? null,
  });