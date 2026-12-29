import { leftOutText } from '../data/cleanup';
import { AWAY_DAYS, NEW_DAYS, SPELL_HOURS, num, pct } from '../dots/facts';
import { REPEAT_DAYS } from '../data/repeats';
import { RULES } from '../story/chapters';
import { leftOutPlays, useAppStore } from '../state/store';
import { Card } from './primitives';

type Rule = [term: string, rule: string];

function Rules({ items }: { items: Rule[] }) {
  return (
    <dl>
      {items.map(([t, d]) => (
        <div key={t}>
          <dt>{t}</dt>
          <dd>{d}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Every counting rule in one place, stated as the code does it. */
export function MethodView() {
  const leftOut = useAppStore(leftOutPlays);
  return (
    <div className="tj-method flex flex-col gap-4">
      <Card id="tj-m-read-h" title="What is read">
        <ul>
          <li>
            Only listening fields: time, track, artist, album, milliseconds played, how a play started and
            ended, skipped, shuffle, offline and platform.
          </li>
          <li>Nothing from your export is uploaded. Files are read in this browser tab.</li>
          <li>
            The one network call is the MusicBrainz lookup, and only if you turn it on. It sends artist names
            and nothing else.
          </li>
          <li>
            Plays you leave out are not counted on any page.{' '}
            {leftOut > 0 ? `${leftOutText(leftOut)}.` : 'Right now nothing is left out.'} The suggestions come
            from words in names, because an export does not say what is children&apos;s music or sleep sound.
          </li>
          <li>Demo data is invented. It is not anyone&apos;s listening.</li>
        </ul>
      </Card>

      <Card id="tj-m-time-h" title="Time">
        <Rules
          items={[
            ['Durations', 'Milliseconds played divided by 3,600,000.'],
            [
              'Time zone',
              'An export stores UTC and does not say where you were. Every hour, day, month and year is read in one zone: your browser zone, unless you pick another in Explore or Single days.',
            ],
            [
              'Quiet hours',
              'The five hours in a row with the fewest plays, for each full quarter of a year. The story tells about them when at least 4 quarters in a row start within 3 hours of each other and the five hours hold at most 10% of the plays.',
            ],
            [
              'Periods',
              'Whole calendar months. "Last month" is the last month in your history, not the last 30 days.',
            ],
            [
              'Partial years',
              'A year is full when your history covers it from January to December. Only full years are compared in the story, and the rankings name the months of the others.',
            ],
            [
              'Broken clocks',
              'Plays with a date before 2006 are skipped. Offline devices sometimes report 1970.',
            ],
          ]}
        />
      </Card>

      <Card id="tj-m-story-h" title="Story chapters">
        <p className="tj-note">A chapter appears only when your plays can carry it.</p>
        <Rules
          items={[
            [
              'Busiest hour',
              `At least ${num(RULES.weekPlays)} plays over ${RULES.weekDays / 7} weeks. It is left out when your quiet hours move around the clock, because an average week would then mislead.`,
            ],
            ['Biggest month', `At least ${RULES.peakMonths} months. The month with the most plays.`],
            [
              'Artist season',
              `One stretch of months, each with ${SPELL_HOURS} hours or more of the artist. It needs ${RULES.seasonHours} hours and ${pct(RULES.seasonShare)} of all your time with that artist.`,
            ],
            [
              'Return',
              `Two such stretches of ${RULES.returnHours} hours or more, the smaller at least ${pct(RULES.returnShare)} of the larger, with ${RULES.returnGap} months or more between them.`,
            ],
            ['One track', `At least ${RULES.repeatPlays} plays within any ${REPEAT_DAYS} days in a row.`],
            [
              'Lifelines',
              `More than ${RULES.lifelineMonths} months of history and at least ${RULES.lifelineArtists} artists with more than one play.`,
            ],
            [
              'Forward button',
              `At least ${pct(RULES.endingShare)} of your plays record how they ended. The older account export does not.`,
            ],
            [
              'Fullest and quietest year',
              `At least two full years, and the fullest has ${pct(RULES.yearRatio - 1)} more hours or above.`,
            ],
            [
              'Countries',
              `At least ${RULES.countries} countries, known for ${pct(RULES.placedShare)} of your plays or more.`,
            ],
          ]}
        />
      </Card>

      <Card id="tj-m-views-h" title="Views">
        <Rules
          items={[
            [
              'Forward',
              "A play whose recorded ending is the forward button (reason_end fwdbtn). Its share counts only plays with a recorded ending. Spotify's own skipped flag is not used: in some years it is never true while forward endings are recorded.",
            ],
            [
              'New and returning',
              `An artist counts as new for ${NEW_DAYS} days after the first play, and as back when ${AWAY_DAYS} days or more passed without one.`,
            ],
            [
              'Lifelines',
              'The most played artists that fit on the screen. A row gets thicker with the square root of its plays, so a single play still shows.',
            ],
            [
              'Sessions',
              'A new session starts after 30 minutes without a play. A play belongs to the day it ended on.',
            ],
            [
              'Rankings',
              'By hours in each year, or in each quarter or month when there are fewer than three years.',
            ],
          ]}
        />
      </Card>

      <Card id="tj-m-origins-h" title="Origins and genres">
        <ul>
          <li>
            Both come from MusicBrainz, matched by artist name only. A match is a name match, not a verified
            identity.
          </li>
          <li>
            A match is accepted only if the top result scores 100, its name or alias equals the artist name,
            and no other result also scores 100.
          </li>
          <li>Country is the artist country MusicBrainz records. It is never where you listened.</li>
          <li>Genre groups are broad buckets built from community tags.</li>
          <li>Artists without a confident match have no known genre or country. Nothing is guessed.</li>
          <li>Licences: country and area data is CC0. Tags are CC BY-NC-SA 3.0.</li>
        </ul>
      </Card>

      <Card id="tj-m-never-h" title="What this never says">
        <p className="tj-note">Why your listening changed. It counts plays. The reasons are yours.</p>
      </Card>
    </div>
  );
}
