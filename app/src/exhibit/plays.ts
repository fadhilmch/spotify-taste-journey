/** The exhibition's dataset: one entry per play, oldest first. Written by scripts/build-exhibit-data.mjs. */
export interface Plays {
  count: number;
  /** Seconds since the Unix epoch, UTC. */
  sec: Uint32Array;
  ms: Uint32Array;
  /** Index into `artists`. */
  artist: Uint16Array;
  /** Artist names, most listened first. */
  artists: string[];
  firstTs: string;
  lastTs: string;
}

export type PlaysMeta = Pick<Plays, 'count' | 'artists' | 'firstTs' | 'lastTs'>;

/** Views over the packed columns; no copying. Browsers and Node are little-endian, like the file. */
export function decodePlays(buf: ArrayBuffer, meta: PlaysMeta): Plays {
  const n = meta.count;
  if (buf.byteLength !== n * 10) throw new Error('The play data does not match its index.');
  return {
    ...meta,
    sec: new Uint32Array(buf, 0, n),
    ms: new Uint32Array(buf, n * 4, n),
    artist: new Uint16Array(buf, n * 8, n),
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
