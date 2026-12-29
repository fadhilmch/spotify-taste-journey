import type { Plays } from '../dots/plays';

export interface PlaysMeta {
  count: number;
  artists: string[];
}

/** The exhibition's dataset, written by scripts/build-exhibit-data.mjs. Browsers and Node are little-endian, like the file. */
export function decodePlays(buf: ArrayBuffer, { count: n, artists }: PlaysMeta): Plays {
  if (buf.byteLength !== n * 10) throw new Error('The play data does not match its index.');
  const sec = new Uint32Array(buf, 0, n);
  return {
    count: n,
    sec,
    // The exhibition reads every clock time in UTC, and its dataset has no tracks or endings.
    local: sec,
    zone: 'UTC',
    ms: new Uint32Array(buf, n * 4, n),
    artist: new Uint16Array(buf, n * 8, n),
    track: new Uint32Array(n),
    end: new Uint8Array(n),
    artists,
    tracks: [],
  };
}

export async function loadPlays(base = import.meta.env.BASE_URL): Promise<Plays> {
  const get = async (name: string) => {
    const res = await fetch(`${base}exhibit/${name}`);
    if (!res.ok) throw new Error(`Could not load ${name} (${res.status}).`);
    return res;
  };
  const [bin, meta] = await Promise.all([get('plays.bin'), get('meta.json')]);
  return decodePlays(await bin.arrayBuffer(), (await meta.json()) as PlaysMeta);
}
