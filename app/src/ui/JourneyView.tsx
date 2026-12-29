import React from 'react';
import { artistEras, filterToMonths, fmtHours, monthLabel, rangeMonthKeys, topArtists } from '../data/stats';
import type { MonthBucket, PlayAggregate } from '../data/types';
import { useAppStore } from '../state/store';
import { nameColors, OTHER_COLOR } from './theme';
import { Button, Section } from './primitives';

/** Year ticks under a one-column-per-month chart; every other year when there are many. */
export function YearAxis({ months }: { months: string[] }) {
  const n = months.length;
  const ticks = months.flatMap((m, i) => (i === 0 || m.endsWith('-01') ? [{ m, i }] : []));
  return (
    <div className="tj-chart-x" aria-hidden="true">
      {ticks.map(({ m, i }, k) => {
        // A first year with only a few months has no room for its label.
        const room = ((ticks[k + 1]?.i ?? n) - i) / n > 0.07;
        return (
          room && (
            <span key={m} style={{ left: `${(i / n) * 100}%` }}>
              <span className="tj-year-full">{m.slice(0, 2)}</span>
              {m.slice(2, 4)}
            </span>
          )
        );
      })}
    </div>
  );
}

export function JourneyView({ months, aggs }: { months: MonthBucket[]; aggs: PlayAggregate[] }) {
  const range = useAppStore((s) => s.range);
  const month = useAppStore((s) => s.month);
  const setMonth = useAppStore((s) => s.setMonth);

  const rangeKeys = React.useMemo(() => rangeMonthKeys(months, range), [months, range]);
  const total = React.useMemo(
    () => filterToMonths(aggs, rangeKeys).reduce((s, a) => s + a.ms, 0) / 60000,
    [aggs, rangeKeys],
  );
  const maxMin = Math.max(1, ...months.map((m) => m.minutes));
  const curKey = month ?? months[months.length - 1]?.key;
  const cur = months.find((m) => m.key === curKey) ?? months[months.length - 1];
  const curAggs = cur ? aggs.filter((a) => a.month === cur.key) : [];
  const curTop = topArtists(curAggs, 3);
  const eras = React.useMemo(() => artistEras(months, aggs), [months, aggs]);
  const spans = React.useMemo(() => {
    const idx = new Map(months.map((m, i) => [m.key, i]));
    return eras.map((e) => ({
      ...e,
      count: (idx.get(e.to) ?? 0) - (idx.get(e.from) ?? 0) + 1,
      label: `${e.artist}, ${monthLabel(e.from).label} to ${monthLabel(e.to).label}`,
    }));
  }, [eras, months]);
  const longEras = spans.filter((e) => e.count >= 2);
  // Colour goes to the artists who led the most months; the rest stay grey and are named on hover.
  const colors = React.useMemo(() => {
    const led = new Map<string, number>();
    for (const e of spans) led.set(e.artist, (led.get(e.artist) ?? 0) + e.count);
    return nameColors([...led].sort((a, b) => b[1] - a[1]).map(([name]) => name));
  }, [spans]);
  const color = (name: string) => colors.get(name) ?? OTHER_COLOR;
  const curIdx = months.findIndex((m) => m.key === cur?.key);
  const step = (by: number) => setMonth(months[curIdx + by].key);
  const oneMonth = spans.length - longEras.length;
  const rangeLabel =
    { '4w': 'Last month', '6m': '6 months', '1y': '1 year', all: 'All time' }[range] ?? range;

  return (
    <>
      <Section
        id="tj-journey-h"
        title={'Listening over time'}
        aside={
          <>
            {fmtHours(total)}, {rangeLabel.toLowerCase()}
          </>
        }
      >
        <div className="tj-chart" role="group" aria-label="Hours listened per month">
          {months.map((m, i) => (
            <button
              key={m.key}
              type="button"
              className={
                'tj-bar' + (m.key === cur?.key ? ' is-on' : '') + (rangeKeys.has(m.key) ? '' : ' is-dim')
              }
              style={{
                height: `${(m.minutes / maxMin) * 100}%`,
                animationDelay: `${Math.min(i, 30) * 14}ms`,
              }}
              onClick={() => setMonth(m.key)}
              // One tab stop for the whole chart: arrow keys move the month.
              tabIndex={m.key === cur?.key ? 0 : -1}
              onKeyDown={(ev) => {
                const next = months[i + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0)];
                if (!next || next === m) return;
                ev.preventDefault();
                setMonth(next.key);
                const sibling = ev.key === 'ArrowRight' ? 'nextElementSibling' : 'previousElementSibling';
                (ev.currentTarget[sibling] as HTMLElement | null)?.focus();
              }}
              title={`${m.label}, ${fmtHours(m.minutes)}`}
              aria-label={`${m.label}, ${fmtHours(m.minutes)}`}
              aria-pressed={m.key === cur?.key}
            />
          ))}
        </div>
        <YearAxis months={months.map((m) => m.key)} />
        <div className="tj-monthpick" role="group" aria-label="Selected month">
          <Button variant="ghost" disabled={curIdx <= 0} onClick={() => step(-1)}>
            Previous month
          </Button>
          <strong aria-live="polite">{cur?.label}</strong>
          <Button variant="ghost" disabled={curIdx >= months.length - 1} onClick={() => step(1)}>
            Next month
          </Button>
        </div>
      </Section>

      {cur && (
        <Section id="tj-month-h" title={cur.label} aside={fmtHours(cur.minutes)}>
          {curTop.length > 0 ? (
            <ol className="tj-mini">
              {curTop.map((t, i) => (
                <li key={t.name}>
                  <span className="tj-rank">{i + 1}</span>
                  <span className="tj-mini-name">{t.name}</span>
                  <span className="tj-mini-val">{fmtHours(t.minutes)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="tj-note">No listening recorded this month.</p>
          )}
        </Section>
      )}

      <Section id="tj-eras-h" title={'Artist eras'} aside={'Who led each stretch'}>
        <div className="tj-ribbon" role="group" aria-label="Artist eras across your history">
          {spans.map((e) => (
            <button
              key={e.artist + e.from}
              type="button"
              className={'tj-ribbon-seg' + (e.from <= curKey! && curKey! <= e.to ? ' is-on' : '')}
              style={{ flexGrow: e.count, background: color(e.artist) }}
              title={e.label}
              aria-label={e.label}
              aria-pressed={e.from <= curKey! && curKey! <= e.to}
              onClick={() => setMonth(e.to)}
            />
          ))}
        </div>
        {longEras.length > 0 && (
          <ol className="tj-era-list">
            {longEras.map((e) => (
              <li key={e.artist + e.from}>
                <span className="tj-era-list-name">
                  <i style={{ background: color(e.artist) }} />
                  {e.artist}
                </span>
                <span className="tj-era-list-when">
                  {monthLabel(e.from).label} to {monthLabel(e.to).label}
                </span>
                <span className="tj-era-list-n">{e.count} months</span>
              </li>
            ))}
          </ol>
        )}
        {oneMonth > 0 && (
          <p className="tj-note">
            Plus {oneMonth} one-month {oneMonth === 1 ? 'lead' : 'leads'}
          </p>
        )}
      </Section>
    </>
  );
}
