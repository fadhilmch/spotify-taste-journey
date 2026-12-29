import { leftOutText } from '../data/cleanup';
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
              'An export stores UTC and does not say where you were. Hours, weekdays and active days are read in one zone, the same for every year: your browser zone unless you pick another on the Habits page or in the Hours chapter.',
            ],
            [
              'Hours by year',
              'Each year is its own row, as shares of that year. Years are not averaged into one day, because a pattern that shifts between years would turn the average into an artifact. Years with under 100 plays are left out.',
            ],
            [
              'Quiet hours',
              'The six hours in a row with the least listening, if they hold at most 15% of the year (even listening would give 25%). They count as moved when two years are 3 or more hours apart. A busiest hour is named only when they did not move.',
            ],
            ['Months and years', 'Calendar months in UTC, as the export stores them.'],
            [
              'Ranges',
              'Ranges are whole calendar months. "Last month" is the last calendar month in your history, not the last 30 days.',
            ],
            [
              'Partial years',
              'A first or last year that does not cover 12 months is compared per month and marked *.',
            ],
          ]}
        />
      </Card>

      <Card id="tj-m-story-h" title="Story chapters">
        <Rules
          items={[
            ['Chapter', 'A run of years with the same most-played artist.'],
            [
              'Title wording',
              'Set by the numbers. 25% or more of the run\'s hours is "takes over". "Climbs" means at least three times the hours of the year before, both full years. "Arrives" means first played that year. "Just ahead" means under 25% more hours than second place. Otherwise it is "leads", with the share.',
            ],
            [
              'Quiet year',
              'The full year with the fewest hours per month, if it is at most 75% of the median full year and its top artist has under 5% of its hours. Needs at least 3 full years.',
            ],
          ]}
        />
      </Card>

      <Card id="tj-m-habits-h" title="Habits">
        <Rules
          items={[
            [
              'Forward',
              "A play whose recorded ending is the forward button (reason_end fwdbtn). Spotify's own skipped flag is not used: in some years it is never true while forward endings are recorded.",
            ],
            ['Sessions', 'A new session starts after 30 minutes without a play.'],
            ['Loop', 'The same track 5 or more times in a row, each starting within 30 minutes of the last.'],
            [
              'River',
              "Each year's two most played artists. Months are smoothed across their neighbours, so band widths show the shape, not exact months.",
            ],
            ['Left behind', 'At least 2 hours in total and no plays for 12 months or more.'],
            [
              'Discovery',
              'The first month an artist appears in your history. The story looks for a record month only after the first 12, because nearly everyone is new while a history begins.',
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
          <li>Artists without a confident match stay Uncategorized. Nothing is guessed.</li>
          <li>Licences: country and area data is CC0. Tags are CC BY-NC-SA 3.0.</li>
        </ul>
      </Card>

      <Card id="tj-m-never-h" title="What this never says">
        <p className="tj-note">Why your listening changed. It counts plays. The reasons are yours.</p>
      </Card>
    </div>
  );
}
