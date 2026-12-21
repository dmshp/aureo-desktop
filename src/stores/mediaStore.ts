import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/media";
import { reportError } from "../lib/errors";

interface MediaStore {
  state: api.MediaState | null;
  lyrics: api.LyricsData | null;
  lyricsLoading: boolean;
  history: api.MusicHistoryItem[];
  nowMs: number;
  initialized: boolean;
  lastTrackKey: string | null;
  init: () => Promise<void>;
  control: (action: "play" | "pause" | "toggle" | "next" | "prev") => Promise<void>;
  seek: (ms: number) => Promise<void>;
  refreshHistory: () => Promise<void>;
  fetchLyricsForCurrent: (force?: boolean) => Promise<void>;
}

export const useMediaStore = create<MediaStore>((set, get) => ({
  state: null,
  lyrics: null,
  lyricsLoading: false,
  history: [],
  nowMs: Date.now(),
  initialized: false,
  lastTrackKey: null,

  init: async () => {
    if (get().initialized) return;
    set({ initialized: true });

    try {
      const s = await api.mediaGetState();
      set({ state: s, nowMs: Date.now() });
    } catch (e) {
      console.error("mediaGetState failed:", e);
    }

    await get().refreshHistory();

    setInterval(() => {
      set({ nowMs: Date.now() });
    }, 500);

    await listen<api.MediaState>("media-state-changed", (e) => {
      set({ state: e.payload, nowMs: Date.now() });
      get().refreshHistory();
    });
  },

  control: async (action) => {
    try {
      await api.mediaControl(action);
      setTimeout(() => {
        api.mediaGetState().then((s) => set({ state: s, nowMs: Date.now() })).catch(() => {});
      }, 200);
    } catch (e) {
      reportError("Gagal mengontrol media", e);
    }
  },

  seek: async (ms) => {
    try {
      await api.mediaSeek(ms);
      setTimeout(() => {
        api.mediaGetState().then((s) => set({ state: s, nowMs: Date.now() })).catch(() => {});
      }, 200);
    } catch (e) {
      reportError("Gagal melakukan seek media", e);
    }
  },

  refreshHistory: async () => {
    try {
      const h = await api.mediaGetHistory();
      set({ history: h });
    } catch {}
  },

  fetchLyricsForCurrent: async (force = false) => {
    const st = get().state;
    if (!st?.available || !st.title) return;

    const artist = st.artist ?? "";
    const key = `${st.title.toLowerCase()}|${artist.toLowerCase()}`;
    if (!force && key === get().lastTrackKey && get().lyrics) return;

    set({ lastTrackKey: key, lyricsLoading: true });

    try {
      const data = await api.lyricsFetch({
        title: st.title,
        artist: artist || "Unknown Artist",
        album: st.album,
        durationMs: st.duration_ms,
      });
      // Pastikan track belum berubah selama fetch
      if (get().lastTrackKey === key) {
        set({ lyrics: data, lyricsLoading: false });
      }
    } catch (e) {
      console.error("lyricsFetch failed:", e);
      set({ lyricsLoading: false });
    }
  },
}));