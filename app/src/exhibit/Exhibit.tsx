import React from 'react';
import * as copy from './captions';
import { DotStory } from '../dots/DotStory';
import { computeFacts, monthName, num, playsIn, type Facts } from '../dots/facts';
import { loadPlays } from './loadPlays';

/** The authored story: one dot per play, rearranged as the captions scroll past. */
export function Exhibit({ onOpenTool }: { onOpenTool: () => void }) {
  const { facts, failed, retry } = useFacts();
  return (
    <main className="dots">
      <header className="dot-head">
        <h1>
          <span className="dot-count">
            {facts ? num(facts.plays.count) : failed ? copy.NO_COUNT : '\u00a0'}
          </span>{' '}
          {copy.TITLE}
        </h1>
        <div className="dot-by">
          <p>
            <strong>{copy.AUTHOR}</strong>
            {facts && ` ${copy.byline(facts)}`}
          </p>
          <button type="button" className="dot-link" onClick={onOpenTool}>
            {copy.OPEN_TOOL_SHORT}
          </button>
        </div>
      </header>
      {facts ? (
        <>
          <Story facts={facts} />
          <Made facts={facts} />
        </>
      ) : (
        <div className="dot-wait" role={failed ? 'alert' : 'status'}>
          <p>{failed ? copy.LOAD_FAILED : copy.LOADING}</p>
          {failed && (
            <button type="button" className="dot-button" onClick={retry}>
              {copy.RETRY}
            </button>
          )}
        </div>
      )}
      <section className="dot-end">
        <button type="button" className="dot-button is-large" onClick={onOpenTool}>
          {copy.OPEN_TOOL}
        </button>
        <p>{copy.TOOL_PITCH}</p>
      </section>
    </main>
  );
}

function useFacts() {
  const [facts, setFacts] = React.useState<Facts | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let current = true;
    loadPlays().then(
      (plays) => current && setFacts(computeFacts(plays)),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [attempt]);
  const retry = () => {
    setFailed(false);
    setAttempt((a) => a + 1);
  };
  return { facts, failed, retry };
}

function Story({ facts }: { facts: Facts }) {
  const chapters = React.useMemo(() => copy.captions(facts), [facts]);
  return <DotStory facts={facts} chapters={chapters} />;
}

function Made({ facts }: { facts: Facts }) {
  return (
    <section className="dot-made">
      <h2>{copy.MADE_TITLE}</h2>
      <dl>
        {copy.madeOf(facts).map((m) => (
          <div key={m.title}>
            <dt>{m.title}</dt>
            <dd>{m.text}</dd>
          </div>
        ))}
      </dl>
      <p>
        <a href={copy.SOURCE_URL}>{copy.SOURCE_LINK}</a>
      </p>
      <details>
        <summary>{copy.TABLE_TITLE}</summary>
        <div className="dot-table" tabIndex={0} role="region" aria-label={copy.TABLE_TITLE}>
          <table>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Plays</th>
                <th scope="col">Hours</th>
                <th scope="col">Most time</th>
              </tr>
            </thead>
            <tbody>
              {facts.months.map((m) => (
                <tr key={monthName(m)}>
                  <th scope="row">{monthName(m)}</th>
                  <td>{num(playsIn(m))}</td>
                  <td>{num(m.hours)}</td>
                  <td>{facts.plays.artists[m.top]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
