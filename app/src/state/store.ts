import { create } from 'zustand';
import { browserZone } from '../data/zone';
import { buildDemoEvents, DEMO_GENRES } from '../data/demoData';
import { matchArtists, normalizeArtistName } from '../data/genreService';
import { readCollectionFile, type CollectionStats } from '../data/collection';
import type { ParseSummary } from '../data/types';
import { keptPlays, type LeaveOut } from '../data/cleanup';
import { spanOf, uniqueArtists } from '../data/parseExport';
import { extractZipJson, isZipName, type FileReport, type PickedFile } from '../data/importFiles';
import type { ArtistGenre, ArtistOrigin, PlayEvent, View } from '../data/types';
import type { Arrangement } from '../dots/layouts';
import type { Colour } from '../dots/paint';

export type Source = 'demo' | 'export' | null;
export type MatchState = 'idle' | 'matching' | 'done' | 'error';

/** What the person has set up in Explore. Names and month keys, so it survives a new time zone or a cleanup. */
export interface Look {
  arrangement: Arrangement;
  /** Null until the person chooses one; Explore then picks by what is lit. */
  colour: Colour | null;
  artist: string | null;
  /** First and last month, YYYY-MM. */
  period: readonly [string, string] | null;
  /** One entry of the colour key. */
  key: string | null;
}
const FIRST_LOOK: Look = { arrangement: 'field', colour: null, artist: null, period: null, key: null };

interface AppState {
  source: Source;
  fileName: string | null;
  parseInfo: Omit<ParseSummary, 'events'> | null;
  /** Per picked file: recognized as listening history or skipped, and why. */
  fileReports: FileReport[] | null;
  /** Your export as read, kept so plays left out can come back without reading the files again. */
  fullImport: ParseSummary | null;
  /** What the listener chose to leave out. Everything below is counted from the plays that stay. */
  leaveOut: LeaveOut;
  /** The page for choosing what to leave out is open. */
  cleaning: boolean;
  events: PlayEvent[];
  genres: Record<string, ArtistGenre>;
  genresAreDemo: boolean;
  /** Origins from an imported collection file, keyed by normalized artist name. Country only (CC0). */
  origins: Record<string, ArtistOrigin>;
  collectionStats: CollectionStats | null;
  collectionError: string | null;
  matchState: MatchState;
  matchProgress: { done: number; total: number };
  matchError: string | null;
  loading: boolean;
  error: string | null;
  view: View;
  look: Look;
  /** The day open on the Days page, in days since the epoch; null opens the first suggestion. */
  day: number | null;
  /** IANA time zone every hour, weekday and day figure is read in. */
  zone: string;

  loadDemo: () => void;
  loadFile: (file: File) => Promise<void>;
  loadFiles: (files: File[]) => Promise<void>;
  loadProgress: { done: number; total: number } | null;
  setCleaning: (open: boolean) => void;
  /** Recounts everything without the chosen plays. An empty choice restores them all. */
  applyLeaveOut: (out: LeaveOut) => void;
  startMatching: () => Promise<void>;
  loadCollection: (file: File) => Promise<void>;
  setView: (v: View) => void;
  setLook: (l: Partial<Look>) => void;
  /** Changes what Explore shows and goes there. */
  explore: (l: Partial<Look>) => void;
  openDay: (day: number) => void;
  setZone: (z: string) => void;
  clearError: () => void;
  reset: () => void;
}

/** How many plays of the loaded export the listener left out. */
export const leftOutPlays = (s: AppState) =>
  s.fullImport && s.parseInfo ? s.fullImport.eventCount - s.parseInfo.eventCount : 0;

let matchAbort: AbortController | null = null;

// Raw errors (SyntaxError from JSON.parse, URL/Worker failures) mean nothing to
// someone picking a file - translate them into what to do next.
export function friendlyImportError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    /streaming-history export|No music plays found|No listening history found|ZIP|too large|more data than|more than \d+ JSON files/i.test(
      msg,
    )
  )
    return msg;
  if (/JSON|Unexpected token|parse/i.test(msg)) {
    return 'That file is not valid JSON. Pick a Streaming_History_Audio JSON file from your Spotify export.';
  }
  return 'Those files could not be read as a Spotify export. Pick the Spotify export ZIP or its Streaming_History JSON files.';
}

export const useAppStore = create<AppState>((set, get) => ({
  source: null,
  fileName: null,
  parseInfo: null,
  fileReports: null,
  fullImport: null,
  leaveOut: new Set(),
  cleaning: false,
  events: [],
  genres: {},
  genresAreDemo: false,
  origins: {},
  collectionStats: null,
  collectionError: null,
  matchState: 'idle',
  matchProgress: { done: 0, total: 0 },
  matchError: null,
  loading: false,
  loadProgress: null,
  error: null,
  view: 'story',
  look: FIRST_LOOK,
  day: null,
  zone: browserZone(),

  loadDemo: () => {
    matchAbort?.abort();
    set({
      source: 'demo',
      fileName: null,
      parseInfo: null,
      fileReports: null,
      fullImport: null,
      leaveOut: new Set(),
      cleaning: false,
      events: buildDemoEvents(),
      // The demo's hours are written as UTC, so its evenings stay evenings for everyone.
      zone: 'UTC',
      genres: { ...DEMO_GENRES },
      genresAreDemo: true,
      origins: {},
      collectionStats: null,
      collectionError: null,
      matchState: 'done',
      matchProgress: { done: 0, total: 0 },
      matchError: null,
      loading: false,
      error: null,
      look: FIRST_LOOK,
      day: null,
    });
  },

  loadFile: async (file: File) => get().loadFiles([file]),

  loadFiles: async (files: File[]) => {
    matchAbort?.abort();
    set({ loading: true, error: null, loadProgress: null });
    try {
      // Unpack any ZIPs first: the picker accepts the whole export archive,
      // loose JSON files, or a mix of both.
      const picked: PickedFile[] = [];
      for (const f of files) {
        if (isZipName(f.name)) {
          if (f.size > 512 * 1024 * 1024) {
            throw new Error(
              'That ZIP is too large to read here. Unzip it and pick the Streaming History JSON files instead.',
            );
          }
          picked.push(...extractZipJson(new Uint8Array(await f.arrayBuffer())));
        } else {
          picked.push({ name: f.name, text: await f.text() });
        }
      }
      const result = await new Promise<{ summary: ParseSummary; reports: FileReport[] }>(
        (resolve, reject) => {
          const worker = new Worker(new URL('../workers/parseWorker.ts', import.meta.url), {
            type: 'module',
          });
          worker.onmessage = (
            e: MessageEvent<{
              ok?: boolean;
              summary?: ParseSummary;
              reports?: FileReport[];
              error?: string;
              progress?: { done: number; total: number };
            }>,
          ) => {
            if (e.data.progress) {
              set({ loadProgress: e.data.progress });
              return;
            }
            worker.terminate();
            if (e.data.ok && e.data.summary && e.data.reports) {
              resolve({ summary: e.data.summary, reports: e.data.reports });
            } else {
              reject(new Error(e.data.error ?? 'Could not parse this file.'));
            }
          };
          worker.onerror = () => {
            worker.terminate();
            reject(new Error('Could not parse this file.'));
          };
          worker.postMessage(picked);
        },
      );
      const { summary, reports } = result;
      const { events, ...parseInfo } = summary;
      set({
        source: 'export',
        fileName: files.length === 1 ? files[0].name : `${files.length} files`,
        parseInfo,
        fileReports: reports,
        fullImport: summary,
        leaveOut: new Set(),
        cleaning: false,
        events,
        zone: browserZone(),
        view: 'story',
        genres: {},
        genresAreDemo: false,
        origins: {},
        collectionStats: null,
        collectionError: null,
        matchState: 'idle',
        matchProgress: { done: 0, total: 0 },
        matchError: null,
        loading: false,
        error: null,
        look: FIRST_LOOK,
        day: null,
        loadProgress: null,
      });
      // No genre matching here on purpose: matching sends artist names to
      // MusicBrainz, so it only starts after explicit opt-in (Origins and genres page).
    } catch (err) {
      set({ loading: false, loadProgress: null, error: friendlyImportError(err) });
    }
  },

  setCleaning: (cleaning) => set({ cleaning }),

  applyLeaveOut: (leaveOut) => {
    const { fullImport, parseInfo, events: before, matchState, look } = get();
    if (!fullImport || !parseInfo) return;
    const events = keptPlays(fullImport.events, leaveOut);
    if (events.length === 0) return;
    const artists = new Set(events.map((e) => e.artist));
    // The lookup works through a list of names, so a running one starts over with the new list. A finished
    // one goes on only when artists came back. Names already looked up are read from the cache.
    const known = new Set(before.map((a) => a.artist));
    const lookUp =
      matchState === 'matching' || (matchState === 'done' && [...artists].some((a) => !known.has(a)));
    if (lookUp) matchAbort?.abort();
    set({
      leaveOut,
      cleaning: false,
      events,
      parseInfo: { ...parseInfo, eventCount: events.length, ...spanOf(events) },
      look: { ...look, artist: look.artist !== null && artists.has(look.artist) ? look.artist : null },
      day: null,
      matchState: lookUp ? 'idle' : matchState,
    });
    if (lookUp) void get().startMatching();
  },

  startMatching: async () => {
    const { events, matchState } = get();
    if (events.length === 0 || matchState === 'matching') return;
    matchAbort?.abort();
    const controller = new AbortController();
    matchAbort = controller;
    const names = uniqueArtists(events);
    set({ matchState: 'matching', matchProgress: { done: 0, total: names.length }, matchError: null });
    try {
      const found = await matchArtists(names, {
        signal: controller.signal,
        onProgress: (done, total, found) => {
          if (controller.signal.aborted) return;
          set((s) => ({
            matchProgress: { done, total },
            genres: Object.keys(found).length ? { ...s.genres, ...found } : s.genres,
          }));
        },
      });
      if (controller.signal.aborted) return;
      set((s) => ({ genres: { ...s.genres, ...found }, matchState: 'done' }));
    } catch (err) {
      if (controller.signal.aborted) return;
      set({
        matchState: 'error',
        matchError: err instanceof Error ? err.message : 'Genre matching failed.',
      });
    }
  },

  loadCollection: async (file) => {
    try {
      const { origins, stats } = await readCollectionFile(file);
      // Keep only artists that are in the loaded history, left out or not: nothing else is kept in memory.
      const { fullImport, events } = get();
      const mine = new Set(uniqueArtists(fullImport?.events ?? events).map(normalizeArtistName));
      const kept: Record<string, ArtistOrigin> = {};
      for (const [k, v] of Object.entries(origins)) if (mine.has(k)) kept[k] = v;
      set({ origins: kept, collectionStats: stats, collectionError: null });
    } catch (err) {
      set({
        collectionError: err instanceof Error ? err.message : 'Could not read this file.',
      });
    }
  },

  setView: (view) => set({ view, cleaning: false }),
  setLook: (l) => set((s) => ({ look: { ...s.look, ...l } })),
  explore: (l) => set((s) => ({ look: { ...s.look, ...l }, view: 'explore', cleaning: false })),
  openDay: (day) => set({ day, view: 'days', cleaning: false }),
  setZone: (zone) => set({ zone }),

  clearError: () => set({ error: null }),
  reset: () => {
    matchAbort?.abort();
    set({
      source: null,
      fileName: null,
      parseInfo: null,
      fileReports: null,
      fullImport: null,
      leaveOut: new Set(),
      cleaning: false,
      events: [],
      genres: {},
      genresAreDemo: false,
      origins: {},
      collectionStats: null,
      collectionError: null,
      matchState: 'idle',
      matchProgress: { done: 0, total: 0 },
      matchError: null,
      loading: false,
      loadProgress: null,
      error: null,
      look: FIRST_LOOK,
      day: null,
    });
  },
}));
