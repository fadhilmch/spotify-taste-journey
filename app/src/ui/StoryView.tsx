import React from 'react';
import {
  discoveries,
  fmtHours,
  hoursByYear,
  mixStats,
  monthLabel,
  sessions,
  skipStats,
  weekdayHistogram,
} from '../data/stats';
import type { MonthBucket, PlayAggregate } from '../data/types';
import type { DiscoveryStats } from '../data/stats';
import { useAppStore } from '../state/store';
import { HourHeat } from './HourHeat';
import { YearAxis } from './JourneyView';
import { Card, CardAside } from './primitives';
import { ZoneSelect } from './ZoneSelect';

const WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function DiscoveryBars({ disc, allMonths }: { disc: DiscoveryStats; allMonths: string[] }) {
  const [sel, setSel] = React.useState<string | null>(null);
  const countOf = new Map(disc.byMonth.map((m) => [m.month, m.count]));
  // Continuous chronological axis: months with no first-listens stay visible as empty.
  const rows = allMonths.map((month) => ({ month, count: countOf.get(month) ?? 0 }));
  const max = Math.max(1, ...rows.map((m) => m.count));
  const selRow = disc.byMonthArtists.find((m) => m.month === sel) ?? null;
  const selCount = countOf.get(sel ?? '') ?? 0;
  return (
    <div className="tj-disc">
      <div className="tj-disc-bars" role="group" aria-label="New artists heard for the first time per month">
        {rows.map((m, i) => {
          const isSel = sel === m.month;
          const isPeak = m.count === max && m.count > 0;
          return (
            <button
              key={m.month}
              type="button"
              className={'tj-disc-col' + (isSel ? ' is-sel' : '')}
              aria-label={`${monthLabel(m.month).label}: ${m.count} new artist${m.count === 1 ? '' : 's'}`}
              aria-pressed={isSel}
              // One tab stop for the whole chart: arrow keys move between months.
              tabIndex={m.month === (sel ?? rows[0].month) ? 0 : -1}
              onKeyDown={(ev) => {
                const next = rows[i + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0)];
                if (!next || next === m) return;
                ev.preventDefault();
                setSel(next.month);
                const sibling = ev.key === 'ArrowRight' ? 'nextElementSibling' : 'previousElementSibling';
                (ev.currentTarget[sibling] as HTMLElement | null)?.focus();
              }}
              onClick={() => setSel(isSel ? null : m.month)}
            >
              <span className="tj-disc-val">{m.count > 0 && (isSel || isPeak) ? m.count : ''}</span>
              <span
                className={'tj-disc-bar' + (isPeak ? ' is-peak' : '')}
                style={{
                  height: `calc((100% - 18px) * ${m.count / max})`,
                  animationDelay: `${Math.min(i, 30) * 18}ms`,
                }}
              />
            </button>
          );
        })}
      </div>
      <YearAxis months={allMonths} />
      {sel && (
        <div className="tj-disc-detail">
          <h4 className="tj-sub-h">
            {monthLabel(sel).label}: {selCount} first {selCount === 1 ? 'listen' : 'listens'}
          </h4>
          {selRow && selCount > 0 ? (
            <>
              <ol className="tj-mini">
                {selRow.artists.slice(0, 5).map((a, i) => (
                  <li key={`d-${a}`}>
                    <span className="tj-rank">{i + 1}</span>
                    <span className="tj-mini-name">{a}</span>
                  </li>
                ))}
              </ol>
              {selCount > Math.min(selRow.artists.length, 5) && (
                <p className="tj-note">
                  Plus {selCount - Math.min(selRow.artists.length, 5)} more first heard that month.
                </p>
              )}
            </>
          ) : (
            <p className="tj-note">No new artists arrived that month.</p>
          )}
        </div>
      )}
    </div>
  );
}

function MiniBars({
  values,
  labels,
  ariaLabel,
  highlightPeak,
}: {
  values: number[];
  labels: string[];
  ariaLabel: string;
  highlightPeak?: boolean;
}) {
  const max = Math.max(1, ...values);
  return (
    <div
      className="tj-minibars"
      role="img"
      aria-label={`${ariaLabel}: ${values.map((v, i) => `${labels[i]} ${fmtHours(v)}`).join(', ')}`}
    >
      {values.map((v, i) => (
        <div key={labels[i]} className="tj-minibar-col">
          <span className="tj-disc-val">{fmtHours(v)}</span>
          <div
            className={'tj-minibar' + (highlightPeak && v === max && v > 0 ? ' is-peak' : '')}
            style={{
              height: `calc((100% - 40px) * ${v / max})`,
              animationDelay: `${i * 30}ms`,
            }}
          />
          <span className="tj-minibar-x">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function StoryView({ months, aggs }: { months: MonthBucket[]; aggs: PlayAggregate[] }) {
  const events = useAppStore((s) => s.events);
  const zone = useAppStore((s) => s.zone);

  // Habits always cover all time: this page has no range chips, so it must not
  // silently follow a range picked on another page.
  const { hours, week, skips, sess, mix } = React.useMemo(
    () => ({
      hours: hoursByYear(events, zone),
      week: weekdayHistogram(events, zone),
      skips: skipStats(events),
      sess: sessions(events, zone),
      mix: mixStats(events),
    }),
    [events, zone],
  );
  const disc = React.useMemo(() => discoveries(aggs), [aggs]);

  return (
    <>
      <Card id="tj-hours-h" title="Hours of the day, year by year" aside={<ZoneSelect />}>
        {hours.length > 0 ? (
          <>
            <HourHeat rows={hours} zone={zone} />
            <p className="tj-note">
              An export stores UTC and no time zone, so every year is read in the one zone you pick here. If
              the pattern slides sideways between rows, the export cannot say why, and one average over all
              years would not describe any of them.
            </p>
          </>
        ) : (
          <p className="tj-note">Hours need at least 100 timed plays in a year.</p>
        )}
      </Card>

      {events.length > 0 && (
        <Card id="tj-week-h" title="By weekday" aside={<CardAside>All years, days in {zone}</CardAside>}>
          <MiniBars values={week} labels={WEEKDAY} ariaLabel="Hours per weekday" highlightPeak />
        </Card>
      )}

      <Card
        id="tj-disc-h"
        title="Discoveries"
        aside={<CardAside>{disc.totalArtists.toLocaleString('en-US')} artists on record</CardAside>}
      >
        <DiscoveryBars disc={disc} allMonths={months.map((m) => m.key)} />
        <p className="tj-note">
          First-ever listens, counted across your full history. Pick a month to see who arrived then.
        </p>
        <ul className="tj-facts">
          <li>
            <strong>{disc.keepers.toLocaleString('en-US')}</strong> keepers, heard in at least three different
            months
          </li>
          <li>
            <strong>{disc.oneMonthWonders.toLocaleString('en-US')}</strong> one-month wonders, heard in a
            single month
          </li>
          {disc.latest.length > 0 && (
            <li>
              Latest first-listens:{' '}
              {disc.latest
                .slice(0, 3)
                .map((l) => l.artist)
                .join(', ')}
            </li>
          )}
        </ul>
      </Card>

      <Card
        id="tj-skip-h"
        title="Skips and sessions"
        aside={
          skips.hasEnds ? <CardAside>{Math.round(skips.rate * 100)}% ended on forward</CardAside> : undefined
        }
      >
        {skips.hasEnds ? (
          <>
            {skips.byArtist.length > 0 && (
              <ol className="tj-mini">
                {skips.byArtist.slice(0, 3).map((a, i) => (
                  <li key={a.artist}>
                    <span className="tj-rank">{i + 1}</span>
                    <span className="tj-mini-name">{a.artist}</span>
                    <span className="tj-mini-val">{Math.round(a.skipRate * 100)}% forward</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="tj-note">
              Forward means the play&apos;s recorded ending is the forward button; only artists with 20+ plays
              are ranked.
            </p>
          </>
        ) : (
          <p className="tj-note">
            This file doesn&apos;t record how plays ended (older exports don&apos;t), so forward-button stats
            stay blank rather than guessed.
          </p>
        )}
        {sess.count > 0 && (
          <ul className="tj-facts">
            <li>
              <strong>{sess.count.toLocaleString()}</strong> listening sessions (a gap of 30+ minutes splits
              them)
            </li>
            <li>
              Longest session: <strong>{fmtHours(sess.longestMin)}</strong> across{' '}
              <strong>{sess.activeDays.toLocaleString()}</strong> active days
            </li>
          </ul>
        )}
      </Card>

      {(mix.shuffleShare !== null || mix.platforms.length > 0) && (
        <Card id="tj-mix-h" title="How you listened">
          <ul className="tj-facts">
            {mix.shuffleShare !== null && (
              <li>
                Shuffle on for <strong>{Math.round(mix.shuffleShare * 100)}%</strong> of flagged plays
              </li>
            )}
            {mix.offlineShare !== null && (
              <li>
                <strong>{Math.round(mix.offlineShare * 100)}%</strong> of flagged plays were offline
              </li>
            )}
            {mix.platforms.length > 0 && (
              <li>
                By minutes:{' '}
                {mix.platforms
                  .slice(0, 4)
                  .map((p) => `${p.name} ${Math.round(p.share * 100)}%`)
                  .join(', ')}
              </li>
            )}
          </ul>
        </Card>
      )}
    </>
  );
}
