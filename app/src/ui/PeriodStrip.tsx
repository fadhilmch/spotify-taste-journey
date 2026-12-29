import React from 'react';
import { monthName, monthRange, playsIn, plural, type Facts } from '../dots/facts';
import { timeTicks } from '../dots/layouts';
import { Chip } from './primitives';
import { useSize } from './useSize';

type Period = readonly [number, number] | null;

const PRESETS: Array<[string, number]> = [
  ['Last 12 months', 12],
  ['6 months', 6],
  ['Last month', 1],
];

const clampTo = (v: number, last: number) => Math.max(0, Math.min(last, v));

/** Plays per month, with a stretch you can drag, step from the keyboard or set with a button. */
export function PeriodStrip({
  facts,
  value,
  onChange,
}: {
  facts: Facts;
  value: Period;
  onChange: (p: Period) => void;
}) {
  const { months } = facts;
  const last = months.length - 1;
  const [strip, { w }] = useSize<HTMLDivElement>({ w: 640, h: 56 });
  /** The stretch while it is being dragged; the page follows when the pointer lets go. */
  const [draft, setDraft] = React.useState<{ anchor: number; to: number } | null>(null);
  if (last < 1) return null;

  const range = (a: number, b: number): readonly [number, number] => [Math.min(a, b), Math.max(a, b)];
  const shown = draft ? range(draft.anchor, draft.to) : (value ?? [0, last]);
  const commit = ([from, to]: readonly [number, number]) =>
    onChange(from === 0 && to === last ? null : [from, to]);
  const most = Math.max(...months.map(playsIn));
  const monthAt = (e: React.PointerEvent) => {
    const box = strip.current!.getBoundingClientRect();
    return clampTo(Math.floor(((e.clientX - box.left) / box.width) * months.length), last);
  };
  const start = (m: number) => Date.UTC(months[m].year, months[m].month, 1) / 1000;
  const ticks = timeTicks(
    start(0),
    Date.UTC(months[last].year, months[last].month + 1, 1) / 1000,
    w,
    'month',
  );

  const thumb = (end: 0 | 1) => {
    const at = shown[end];
    const [min, max] = end === 0 ? [0, shown[1]] : [shown[0], last];
    const move = (to: number) => {
      const m = Math.max(min, Math.min(max, to));
      commit(end === 0 ? [m, shown[1]] : [shown[0], m]);
    };
    return (
      <span
        className="tj-brush-thumb"
        role="slider"
        tabIndex={0}
        aria-label={end === 0 ? 'First month' : 'Last month'}
        aria-valuemin={min + 1}
        aria-valuemax={max + 1}
        aria-valuenow={at + 1}
        aria-valuetext={monthName(months[at])}
        style={{ left: `${((at + end) / months.length) * 100}%` }}
        onKeyDown={(e) => {
          const to = {
            ArrowLeft: at - 1,
            ArrowDown: at - 1,
            ArrowRight: at + 1,
            ArrowUp: at + 1,
            PageDown: at - 12,
            PageUp: at + 12,
            Home: min,
            End: max,
          }[e.key];
          if (to === undefined) return;
          e.preventDefault();
          move(to);
        }}
      />
    );
  };

  const isPreset = (n: number) =>
    value !== null && value[1] === last && value[0] === Math.max(0, last - n + 1);
  return (
    <div className="tj-period" role="group" aria-label="Period">
      <div className="tj-period-head">
        <div className="tj-ranges">
          <Chip on={value === null} onClick={() => onChange(null)}>
            All time
          </Chip>
          {PRESETS.filter(([, n]) => n <= last).map(([label, n]) => (
            <Chip key={label} on={isPreset(n)} onClick={() => commit([last - n + 1, last])}>
              {label}
            </Chip>
          ))}
        </div>
        <p className="tj-note" role="status">
          {monthRange(months[shown[0]], months[shown[1]])},{' '}
          {plural(months[shown[1]].to - months[shown[0]].from, 'play')}
        </p>
      </div>
      <div
        className="tj-brush"
        ref={strip}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const m = monthAt(e);
          // Near an edge of the chosen stretch, drag that edge; anywhere else, start a new one.
          const slack = Math.max(1, Math.round(months.length * 0.015));
          const anchor =
            value && Math.abs(m - value[0]) <= slack && m <= value[1] - slack
              ? value[1]
              : value && Math.abs(m - value[1]) <= slack && m >= value[0] + slack
                ? value[0]
                : m;
          setDraft({ anchor, to: m });
        }}
        onPointerMove={(e) => draft && setDraft({ ...draft, to: monthAt(e) })}
        onPointerUp={() => {
          if (draft) commit(range(draft.anchor, draft.to));
          setDraft(null);
        }}
        onPointerCancel={() => setDraft(null)}
      >
        {months.map((m, i) => (
          <i
            key={i}
            className={i >= shown[0] && i <= shown[1] ? 'on' : undefined}
            style={{ height: `${(playsIn(m) / most) * 100}%` }}
          />
        ))}
        {thumb(0)}
        {thumb(1)}
      </div>
      <div className="tj-brush-years" aria-hidden="true">
        {ticks.map((t) => (
          <span
            key={t.sec}
            style={{ left: `${((t.sec - start(0)) / (start(last) + 30 * 86400 - start(0))) * 100}%` }}
          >
            {t.text}
          </span>
        ))}
      </div>
    </div>
  );
}
