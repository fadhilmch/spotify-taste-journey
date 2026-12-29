import React from 'react';
import type { Narrative } from '../data/narrative';
import { useSize } from './useSize';

/** This chapter's leader, the one before, and a third constant. */
export const LINE_COLORS = ['var(--signal)', 'var(--cobalt)', 'var(--ink)'];
const SLOTS = 3;
const DURATION = 950;
const TOP = 26;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Smoothly move a numeric vector to its target. Jumps at once when motion is reduced. */
export function useTween(target: number[], zeroIndex?: number): number[] {
  const [value, setValue] = React.useState<number[]>(target);
  const valueRef = React.useRef<number[]>(target);

  React.useEffect(() => {
    const to = target;
    const from = (valueRef.current.length === to.length ? valueRef.current : to).slice();
    // The headline number counts up from zero in each chapter, so a new unit never shows a value from the old one.
    if (zeroIndex !== undefined) from[zeroIndex] = 0;
    const reduced = prefersReducedMotion();
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      // A frame's time can be slightly before `start`, which would count from below zero.
      const t = reduced ? 1 : Math.min(1, Math.max(0, now - start) / DURATION);
      const e = ease(t);
      const next = to.map((v, i) => from[i] + (v - from[i]) * e);
      valueRef.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return value;
}

/** Numbers that move between chapters: [from, to, big, alpha*3, line values*3*n]. */
export function chapterVector(story: Narrative, active: number): number[] {
  const { years, beats, series } = story;
  const beat = beats[active];
  const max = Math.max(1, ...beat.artists.flatMap((a) => series[a] ?? []));
  const v = [beat.from, beat.to, beat.big];
  for (let s = 0; s < SLOTS; s += 1) v.push(beat.artists[s] ? 1 : 0);
  for (let s = 0; s < SLOTS; s += 1) {
    const vals = series[beat.artists[s]] ?? [];
    years.forEach((_, k) => v.push((vals[k] ?? 0) / max));
  }
  return v;
}

const fmt = (h: number) => (h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString('en-US'));

/**
 * Two charts on one time axis: hours per year for the chapter's artists above, all listening per month
 * below. A chapter with no artist gives the whole height to all listening.
 */
export function YearChart({ story, active, cur }: { story: Narrative; active: number; cur: number[] }) {
  const { years, beats, series } = story;
  const beat = beats[active];
  const n = years.length;
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const base = H - 24;
  const solo = beat.artists.length === 0;
  const slot = W / n;
  const barW = Math.min(64, slot * 0.72);
  const x = (k: number) => slot * (k + 0.5);
  const split = base - (base - TOP) * 0.36;
  const lineBase = split - 34;
  const y = (f: number) => lineBase - f * (lineBase - TOP - 14);
  const maxHpm = Math.max(1, ...years.map((yr) => yr.hoursPerMonth));
  const [from, to] = cur;
  const lead = series[beat.artists[0]] ?? [];
  const short = slot < 44;

  return (
    <div ref={ref} className="tj-fill">
      <svg
        className="tj-flow-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${solo ? 'All listening per month, by year' : `Artist hours per year above, all listening per month below, with ${beat.artists.join(' and ')} highlighted`}. ${beat.title}.`}
      >
        <rect
          className="tj-flow-band"
          x={x(from) - slot / 2}
          y={0}
          width={Math.max(0, x(to) - x(from)) + slot}
          height={base}
        />
        {!solo && (
          <>
            <text className="tj-axis" x={0} y={12}>
              Hours per year, by artist
            </text>
            <line className="tj-grid-line" x1={0} x2={W} y1={lineBase} y2={lineBase} />
          </>
        )}
        <text className="tj-axis" x={0} y={solo ? 12 : split - 8}>
          All listening, hours per month
        </text>
        {years.map((yr, k) => {
          const h = (yr.hoursPerMonth / maxHpm) * (solo ? base - TOP - 18 : base - split - 14);
          const on = k >= beat.from && k <= beat.to;
          return (
            <g key={yr.year}>
              <rect
                className={
                  'tj-flow-bar' + (yr.partial ? ' tj-flow-bar-partial' : '') + (on && !solo ? ' on' : '')
                }
                x={x(k) - barW / 2}
                y={base - h}
                width={barW}
                height={h}
              />
              {(solo || on) && (
                <text className="tj-axis tj-axis-strong" x={x(k)} y={base - h - 5} textAnchor="middle">
                  {Math.round(yr.hoursPerMonth)}
                </text>
              )}
              <text
                className={'tj-axis' + (on && !solo ? ' tj-axis-strong' : '')}
                x={x(k)}
                y={H - 6}
                textAnchor="middle"
              >
                {short ? `’${yr.year.slice(2)}` : yr.year}
                {yr.partial ? '*' : ''}
              </text>
            </g>
          );
        })}
        {Array.from({ length: SLOTS }, (_, i) => SLOTS - 1 - i).map((s) => {
          const at = 3 + SLOTS + s * n;
          const d = years
            .map((_, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(cur[at + k]).toFixed(1)}`)
            .join(' ');
          return (
            <g key={s} style={{ opacity: solo ? 0 : cur[3 + s] }}>
              <path className="tj-flow-line" d={d} style={{ stroke: LINE_COLORS[s] }} />
              {years.map((yr, k) => (
                <circle
                  key={yr.year}
                  cx={x(k)}
                  cy={y(cur[at + k])}
                  r={k >= beat.from && k <= beat.to ? 5 : 2.5}
                  style={{ fill: LINE_COLORS[s] }}
                />
              ))}
            </g>
          );
        })}
        {beat.kind !== 'constants' &&
          lead.map((h, k) =>
            k >= beat.from && k <= beat.to ? (
              <text
                key={years[k].year}
                className="tj-axis tj-axis-strong"
                x={x(k)}
                y={y(cur[3 + SLOTS + k]) - 11}
                textAnchor="middle"
              >
                {fmt(h)} h
              </text>
            ) : null,
          )}
      </svg>
    </div>
  );
}
