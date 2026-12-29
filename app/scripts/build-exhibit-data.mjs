/**
 * Packs data/streaming-history into the small dataset the exhibition loads.
 * Run after changing the source files: npm run build:exhibit-data
 *
 * Output (app/public/exhibit/):
 * - plays.bin: little-endian columns, one entry per play, oldest first:
 *   Uint32 seconds since the Unix epoch (UTC) x n, Uint32 ms played x n, Uint16 artist index x n.
 * - meta.json: { count, artists, firstTs, lastTs }. Artists are ordered by total time, longest first.
 *
 * Only time, duration and artist leave the source files; tracks and albums are not published.
 * The row rules match src/data/parseExport.ts (exact duplicates once, music rows with time only).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = new URL('../../data/streaming-history/', import.meta.url);
const OUT = new URL('../public/exhibit/', import.meta.url);

const seen = new Set();
const plays = [];
const msByArtist = new Map();
for (const file of readdirSync(SRC)
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  for (const r of JSON.parse(readFileSync(new URL(file, SRC), 'utf8'))) {
    const artist = r.master_metadata_album_artist_name;
    const track = r.master_metadata_track_name;
    const key = `${r.ts}|${artist}|${track}|${r.ms_played}`;
    if (!artist || !track || !(r.ms_played > 0) || seen.has(key)) continue;
    seen.add(key);
    plays.push({ ts: r.ts, sec: Date.parse(r.ts) / 1000, ms: r.ms_played, artist });
    msByArtist.set(artist, (msByArtist.get(artist) ?? 0) + r.ms_played);
  }
}
plays.sort((a, b) => a.sec - b.sec);

const artists = [...msByArtist].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name]) => name);
if (artists.length > 0xffff) throw new Error('Too many artists for a Uint16 index.');
const index = new Map(artists.map((name, i) => [name, i]));

const n = plays.length;
const buf = Buffer.alloc(n * 10);
plays.forEach((p, i) => {
  buf.writeUInt32LE(p.sec, i * 4);
  buf.writeUInt32LE(p.ms, (n + i) * 4);
  buf.writeUInt16LE(index.get(p.artist), n * 8 + i * 2);
});

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('plays.bin', OUT), buf);
writeFileSync(
  new URL('meta.json', OUT),
  JSON.stringify({ count: n, firstTs: plays[0].ts, lastTs: plays[n - 1].ts, artists }) + '\n',
);
console.log(`${n} plays, ${artists.length} artists, ${(buf.length / 1e6).toFixed(2)} MB`);
