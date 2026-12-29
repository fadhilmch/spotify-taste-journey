import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupKey, keptPlays, reviewPlays, tallyLeaveOut } from '../data/cleanup';
import { matchArtists } from '../data/genreService';
import { parseStreamingHistory } from '../data/parseExport';
import type { ParseSummary, PlayEvent } from '../data/types';
import { leftOutPlays, useAppStore } from '../state/store';

vi.mock('../data/genreService', async (original) => ({
  ...(await original<typeof import('../data/genreService')>()),
  matchArtists: vi.fn(),
}));

const row = (ts: string, artist: string, track: string, album = 'Album', ms = 60_000) => ({
  ts,
  ms_played: ms,
  master_metadata_track_name: track,
  master_metadata_album_artist_name: artist,
  master_metadata_album_album_name: album,
});
const read = (rows: unknown[]) => parseStreamingHistory(rows);
const suggest = (artist: string, track = 'Song', album = 'Album') =>
  reviewPlays(read([row('2024-01-01T10:00:00Z', artist, track, album)]).events).suggestions;

describe('cleanup suggestions', () => {
  it.each([
    ['The Nursery Rhymes Club', 'Song', 'Album', 'kids', 'artist', 'nursery rhymes'],
    ['CoComelon', 'Song', 'Album', 'kids', 'artist', 'cocomelon'],
    ['Someone', 'BABY SHARK (Dance Mix)', 'Album', 'kids', 'track', 'baby shark'],
    ['Someone', 'Song', 'Children’s Songs, Vol. 2', 'kids', 'album', "children's songs"],
    [
      'Someone',
      'If You’re Happy and You Know It',
      'Album',
      'kids',
      'track',
      "if you're happy and you know it",
    ],
    ['Canciones Para Ninos', 'Song', 'Album', 'kids', 'artist', 'canciones para niños'],
    ['Someone', 'Lagu Anak-Anak', 'Album', 'kids', 'track', 'lagu anak anak'],
    ['Rain Sounds Lab', 'Song', 'Album', 'sleep', 'artist', 'rain sounds'],
    ['Someone', 'White Noise for Sleeping', 'Album', 'sleep', 'track', 'white noise for sleeping'],
    ['Someone', 'Song', 'Mu\u0301sica para dormir', 'sleep', 'album', 'música para dormir'],
  ])('flags %s / %s / %s', (artist, track, album, group, where, word) => {
    expect(suggest(artist, track, album)).toMatchObject([{ group, where, word }]);
  });

  it.each([
    ['Justin Bieber', 'Baby'],
    ['Britney Spears', '...Baby One More Time'],
    ['Lil Baby', 'Freestyle'],
    ['Sleep Token', 'Take Me Back to Eden'],
    ['Sleep', 'Dopesmoker'],
    ['Sleeping With Sirens', "If You Can't Hang"],
    ['Broods', 'Sleep Baby Sleep'],
    ['lullaboy', 'someone like you'],
    ['The Cure', 'Lullaby'],
    ['Lullaby for the Working Class', 'Honey, Drop the Knife'],
    ['The Weeknd', 'Blinding Lights'],
    ['Cold War Kids', 'First'],
    ['MGMT', 'Kids'],
    ['KIDS SEE GHOSTS', 'Reborn'],
    ['Slick Rick', "Children's Story"],
    ['Clean Bandit', 'Rockabye'],
    ['Disclosure', 'White Noise'],
    ['Yann Tiersen', "Comptine d'un autre été, l'après-midi"],
    ['Buddy Guy', 'Mary Had a Little Lamb'],
    ['Fergie', 'London Bridge'],
    ['Someone', 'Brain Soundsystem'],
    ['子守', '赤ちゃん'],
  ])('leaves %s / %s alone', (artist, track) => {
    expect(suggest(artist, track)).toEqual([]);
  });

  const events = read([
    row('2024-01-01T10:00:00Z', 'Kids Songs Crew', 'Hop'),
    row('2024-01-02T10:00:00Z', 'Kids Songs Crew', 'Rain Sounds'),
    row('2024-01-03T10:00:00Z', 'Mixed Singer', 'Baby Shark'),
    row('2024-01-04T10:00:00Z', 'Mixed Singer', 'Rain Sounds'),
    row('2024-01-05T10:00:00Z', 'Mixed Singer', 'Grown-up Song'),
    row('2024-01-06T10:00:00Z', 'Other', 'Tune'),
  ]).events;

  it('suggests a whole artist on a name match, and only the matching plays otherwise', () => {
    const { suggestions } = reviewPlays(events);
    expect(suggestions.map((s) => [s.key, s.plays])).toEqual([
      ['kids:Kids Songs Crew', 2],
      ['kids:Mixed Singer', 1],
      ['sleep:Mixed Singer', 1],
    ]);
    const kept = keptPlays(events, new Set(['kids:Kids Songs Crew', 'kids:Mixed Singer']));
    expect(kept.map((e) => e.track)).toEqual(['Rain Sounds', 'Grown-up Song', 'Tune']);
  });

  it('tallies exactly what a choice removes, counting overlaps once', () => {
    const review = reviewPlays(events);
    for (const keys of [
      [],
      ['kids:Kids Songs Crew'],
      ['kids:Mixed Singer', 'sleep:Mixed Singer', cleanupKey('all', 'Mixed Singer')],
      review.artists.map((a) => a.key),
    ]) {
      const out = new Set(keys);
      expect(tallyLeaveOut(review, out).plays).toBe(events.length - keptPlays(events, out).length);
    }
  });
});

let summary: ParseSummary;
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  postMessage() {
    this.onmessage?.({ data: { ok: true, summary, reports: [] } } as MessageEvent);
  }
  terminate() {}
}

const importRows = async () => {
  await useAppStore.getState().loadFile({ name: 'a.json', text: async () => '[]' } as File);
  return useAppStore.getState();
};
const totals = (list: Array<{ ms: number }>) => list.reduce((s, x) => s + x.ms, 0);
const expectConsistent = () => {
  const { aggregates, events, parseInfo } = useAppStore.getState();
  expect(totals(aggregates)).toBe(totals(events));
  expect(parseInfo!.eventCount).toBe(events.length);
  const ts = events.map((e: PlayEvent) => e.ts).sort();
  expect([parseInfo!.firstTs, parseInfo!.lastTs]).toEqual([ts[0], ts[ts.length - 1]]);
  expect(new Set(aggregates.map((a) => a.artist))).toEqual(new Set(events.map((e) => e.artist)));
};

describe('leaving plays out of an import', () => {
  const kids = new Set(['kids:Kids Songs Crew']);
  const genre = { groups: ['Pop'], tags: [], source: 'musicbrainz' as const, matchedName: 'Singer' };

  beforeEach(() => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.mocked(matchArtists).mockReset().mockResolvedValue({});
    useAppStore.getState().reset();
    useAppStore.setState({ artistChapter: null, shareFocus: null });
    summary = read([
      row('2023-01-01T10:00:00Z', 'Kids Songs Crew', 'Hop', 'Album', 90_000),
      row('2023-06-01T10:00:00Z', 'Singer', 'One'),
      row('2023-06-02T10:00:00Z', 'Singer', 'One'),
      row('2024-02-01T10:00:00Z', 'Band', 'Two'),
      row('2024-03-01T10:00:00Z', 'Kids Songs Crew', 'Hop', 'Album', 90_000),
    ]);
  });

  it('changes nothing on import, then recounts everything on apply, change and restore', async () => {
    const before = await importRows();
    expect(before.parseInfo!.eventCount).toBe(5);
    expect(leftOutPlays(before)).toBe(0);

    before.applyLeaveOut(kids);
    expectConsistent();
    expect(useAppStore.getState().parseInfo).toMatchObject({
      eventCount: 3,
      firstTs: '2023-06-01T10:00:00Z',
      lastTs: '2024-02-01T10:00:00Z',
      format: 'extended',
    });
    expect(leftOutPlays(useAppStore.getState())).toBe(2);

    // A new choice starts from the full import, not from what is left.
    before.applyLeaveOut(new Set(['all:Singer']));
    expectConsistent();
    expect(useAppStore.getState().events.map((e) => e.artist)).toEqual([
      'Kids Songs Crew',
      'Band',
      'Kids Songs Crew',
    ]);

    before.applyLeaveOut(new Set());
    const back = useAppStore.getState();
    expect(back.events).toEqual(before.events);
    expect(back.aggregates).toEqual(before.aggregates);
    expect(back.parseInfo).toEqual(before.parseInfo);
  });

  it('refuses to leave out every play', async () => {
    const s = await importRows();
    s.applyLeaveOut(new Set(['kids:Kids Songs Crew', 'all:Singer', 'all:Band']));
    expect(useAppStore.getState().events).toHaveLength(5);
    expect(useAppStore.getState().leaveOut.size).toBe(0);
  });

  it('drops a month and a focus that are no longer there, and keeps the ones that are', async () => {
    const s = await importRows();
    useAppStore.setState({ month: '2024-03', artistChapter: 'Kids Songs Crew', shareFocus: 'Singer' });
    s.applyLeaveOut(kids);
    expect(useAppStore.getState()).toMatchObject({ month: null, artistChapter: null, shareFocus: 'Singer' });
    useAppStore.setState({ month: '2023-07' });
    s.applyLeaveOut(new Set());
    expect(useAppStore.getState().month).toBe('2023-07');
  });

  it('is cleared by a new import, the demo and a reset', async () => {
    for (const clear of [importRows, useAppStore.getState().loadDemo, useAppStore.getState().reset]) {
      (await importRows()).applyLeaveOut(kids);
      useAppStore.getState().setCleaning(true);
      await clear();
      const s = useAppStore.getState();
      expect([s.leaveOut.size, leftOutPlays(s), s.cleaning]).toEqual([0, 0, false]);
      expect(s.fullImport?.events.length ?? null).toBe(s.source === 'export' ? 5 : null);
    }
  });

  const asked = () => vi.mocked(matchArtists).mock.calls.map(([names]) => names);

  it('never looks up a left-out artist, and keeps what was already found', async () => {
    const s = await importRows();
    s.applyLeaveOut(kids);
    vi.mocked(matchArtists).mockResolvedValue({ Singer: genre });
    await s.startMatching();
    expect(asked()).toEqual([['Band', 'Singer']]);

    // Leaving out more needs no new lookup; bringing artists back does.
    s.applyLeaveOut(new Set(['kids:Kids Songs Crew', 'all:Singer']));
    expect(asked()).toHaveLength(1);
    expect(useAppStore.getState().matchState).toBe('done');
    expect(useAppStore.getState().genres.Singer).toEqual(genre);
    s.applyLeaveOut(new Set());
    expect(asked()[1]).toEqual(['Band', 'Kids Songs Crew', 'Singer']);
    await vi.waitFor(() => expect(useAppStore.getState().matchState).toBe('done'));
  });

  it('restarts a running lookup with the new names', async () => {
    const s = await importRows();
    vi.mocked(matchArtists).mockImplementationOnce(async (_names, opts) => {
      opts!.onProgress!(1, 3, 'Singer', genre);
      return new Promise(() => {});
    });
    void s.startMatching();
    s.applyLeaveOut(kids);
    expect(vi.mocked(matchArtists).mock.calls[0][1]!.signal!.aborted).toBe(true);
    expect(asked()[1]).toEqual(['Band', 'Singer']);
    expect(useAppStore.getState().genres.Singer).toEqual(genre);
    await vi.waitFor(() => expect(useAppStore.getState().matchState).toBe('done'));
  });
});
