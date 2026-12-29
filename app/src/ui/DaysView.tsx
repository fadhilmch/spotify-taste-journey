import React from 'react';
import { dayFromIso, dayLabel, dayThread, isoDay, listDays, notableDays, type Piece } from '../data/days';
import { playLines } from '../dots/DotStage';
import { WEEKDAYS, duration, hoursText, num, plural, type Facts } from '../dots/facts';
import { useAppStore } from '../state/store';
import { Button, Chip } from './primitives';
import { nameColors, OTHER_COLOR } from './theme';
import { useSize } from './useSize';
import { ZoneSelect } from './ZoneSelect';

/** Artists of the day that get their own colour. */
const COLOURED = 4;

const hhmm = (sec: number) =>
  `${String(Math.floor(sec / 3600) % 24).padStart(2, '0')}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`;

/** A piece of a play inside one row; a play that runs over the end of a row continues on the next. */
interface Block extends Piece {
  a: number;
  b: number;
}
type Row = { from: number; blocks: Block[] } | { quiet: number };

/** Cuts the day into rows of `span` seconds and folds rows without a play into one line. */
function rowsOf(sessions: Piece[][], span: number): Row[] {
  const byRow = new Map<number, Block[]>();
  for (const p of sessions.flat())
    for (let r = Math.floor(p.start / span); r * span < p.end || r * span === p.start; r++) {
      const a = Math.max(p.start, r * span);
      const b = Math.min(p.end, (r + 1) * span);
      if (b < a) break;
      byRow.set(r, [...(byRow.get(r) ?? []), { ...p, a: (a - r * span) / span, b: (b - r * span) / span }]);
    }
  const out: Row[] = [];
  let before = -1;
  for (const r of [...byRow.keys()].sort((x, y) => x - y)) {
    if (before >= 0 && r > before + 1) out.push({ quiet: r - before - 1 });
    out.push({ from: r * span, blocks: byRow.get(r)! });
    before = r;
  }
  return out;
}

/** What did one day sound like? Every play on the clock, as wide as it lasted. */
export function DaysView({ facts }: { facts: Facts }) {
  const { plays } = facts;
  const days = React.useMemo(() => listDays(facts), [facts]);
  const notable = React.useMemo(() => notableDays(facts, days), [facts, days]);
  const wanted = useAppStore((s) => s.day);
  const openDay = useAppStore((s) => s.openDay);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [box, { w }] = useSize<HTMLDivElement>({ w: 900, h: 400 });

  // The chosen day, or the closest one with a play.
  const at = React.useMemo(() => {
    const target = wanted ?? notable[0].day.day;
    let best = 0;
    days.forEach((d, i) => {
      if (Math.abs(d.day - target) < Math.abs(days[best].day - target)) best = i;
    });
    return best;
  }, [days, notable, wanted]);
  const day = days[at];
  const { sessions } = React.useMemo(() => dayThread(facts, day), [facts, day]);
  const half = w < 640;
  const span = half ? 1800 : 3600;
  const rows = React.useMemo(() => rowsOf(sessions, span), [sessions, span]);

  const inDay = Array.from({ length: day.to - day.from }, (_, k) => day.from + k);
  const byArtist = new Map<number, { ms: number; plays: number }>();
  for (const i of inDay) {
    const e = byArtist.get(plays.artist[i]) ?? { ms: 0, plays: 0 };
    e.ms += plays.ms[i];
    e.plays++;
    byArtist.set(plays.artist[i], e);
  }
  const order = [...byArtist].sort((a, b) => b[1].ms - a[1].ms);
  const colors = nameColors(order.slice(0, COLOURED).map(([a]) => plays.artists[a]));
  const colorOf = (a: number) => colors.get(plays.artists[a]) ?? OTHER_COLOR;
  const go = (k: number) => {
    setPicked(null);
    openDay(days[k].day);
  };
  const shown = picked !== null && picked >= day.from && picked < day.to ? picked : null;
  const plotW = w - 52;

  const step = (e: React.KeyboardEvent, i: number) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: day.from, End: day.to - 1 }[e.key];
    if (to === undefined || to < day.from || to >= day.to) return;
    e.preventDefault();
    setPicked(to);
    box.current?.querySelector<HTMLElement>(`[data-play="${to}"]`)?.focus();
  };

  return (
    <div className="tj-page">
      <header className="tj-ask">
        <h2>What did one day sound like?</h2>
        <p>
          Each block is a play, as wide as it lasted. Read it like a page: {half ? 'half an hour' : 'an hour'}{' '}
          per line, and the next line goes on where the last one stopped.
        </p>
      </header>
      <div className="tj-dayhead">
        <div className="tj-ranges" role="group" aria-label="Days to start with">
          {notable.map((n) => (
            <Chip key={n.what} on={n.day === day} onClick={() => go(days.indexOf(n.day))}>
              {n.what}
            </Chip>
          ))}
        </div>
        <div className="tj-tools">
          <Button variant="ghost" disabled={at === 0} onClick={() => go(at - 1)}>
            Day before
          </Button>
          <label className="tj-zone">
            <span className="sr-only">Date</span>
            <input
              type="date"
              value={isoDay(day.day)}
              min={isoDay(days[0].day)}
              max={isoDay(days[days.length - 1].day)}
              onChange={(e) => e.target.value && openDay(dayFromIso(e.target.value))}
            />
          </label>
          <Button variant="ghost" disabled={at === days.length - 1} onClick={() => go(at + 1)}>
            Day after
          </Button>
        </div>
      </div>
      <div className="tj-dayhead">
        <p className="tj-lead" role="status">
          <strong>
            {WEEKDAYS[(day.day + 3) % 7]} {dayLabel(day.day)}
          </strong>
          : {plural(day.to - day.from, 'play')} in {plural(sessions.length, 'session')},{' '}
          {hoursText(day.ms / 3_600_000)}.
        </p>
        <ul className="tj-daykey" aria-label="Artists of the day">
          {order.slice(0, COLOURED).map(([a, v]) => (
            <li key={a}>
              <i style={{ background: colorOf(a) }} />
              {plays.artists[a]} <span>{plural(v.plays, 'play')}</span>
            </li>
          ))}
          {order.length > COLOURED && (
            <li>
              <i style={{ background: OTHER_COLOR }} />
              {plural(order.length - COLOURED, 'other artist')}
            </li>
          )}
        </ul>
      </div>
      <div>
        <div className="tj-day" ref={box}>
          {rows.map((r, k) =>
            'quiet' in r ? (
              <p key={k} className="tj-day-quiet">
                {hoursText((r.quiet * span) / 3600)} without a play
              </p>
            ) : (
              <div key={k} className="tj-day-row">
                <span aria-hidden="true">{hhmm(r.from)}</span>
                <div>
                  {r.blocks.map((b, j) => {
                    const i = b.play;
                    const width = (b.b - b.a) * plotW;
                    const name = plays.tracks[plays.track[i]]?.name ?? plays.artists[plays.artist[i]];
                    const first = b.start >= r.from;
                    return (
                      <button
                        key={j}
                        type="button"
                        data-play={first ? i : undefined}
                        className={'tj-day-play' + (i === shown ? ' is-on' : '')}
                        style={{
                          left: `${b.a * 100}%`,
                          width: `max(2px, calc(${(b.b - b.a) * 100}% - 1px))`,
                          borderTopColor: colorOf(plays.artist[i]),
                        }}
                        tabIndex={first && i === (shown ?? day.from) ? 0 : -1}
                        aria-hidden={!first || undefined}
                        aria-label={`${hhmm(b.start)}, ${playLines(facts, i).join(', ')}`}
                        onClick={() => setPicked(i)}
                        onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(i)}
                        onKeyDown={(e) => step(e, i)}
                      >
                        {width > 56 && <span>{name}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
          )}
        </div>
        <p className="tj-day-now" aria-live="polite">
          {shown === null
            ? 'Point at a block, or use the arrow keys, to see what it was.'
            : playLines(facts, shown).join('. ')}
        </p>
      </div>
      <ZoneSelect />
      <p className="tj-note">
        An export records when a play ended and how long it lasted. The start is worked out from the two. A
        play belongs to the day it ended on, so one that runs past midnight is drawn from 00:00.
      </p>
      <details className="tj-numbers">
        <summary>The day as a list</summary>
        <div className="dot-table" tabIndex={0} role="region" aria-label="Plays of the day">
          <table>
            <thead>
              <tr>
                <th scope="col">Ended</th>
                <th scope="col">Length</th>
                <th scope="col">Track and artist</th>
              </tr>
            </thead>
            <tbody>
              {inDay.map((i) => (
                <tr key={i}>
                  <th scope="row">{hhmm(plays.local[i] - day.day * 86400)}</th>
                  <td>{duration(plays.ms[i])}</td>
                  <td>
                    {plays.tracks[plays.track[i]]?.name}, {plays.artists[plays.artist[i]]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="tj-note">{num(days.length)} days in this history have a play.</p>
    </div>
  );
}
