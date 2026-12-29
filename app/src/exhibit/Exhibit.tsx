import React from 'react';
import '../styles/exhibit.css';
import * as copy from './captions';
import { computeFacts, monthName, num, playsIn, type Facts } from './facts';
import { loadPlays } from './plays';
import { Stage } from './Stage';

/** The authored story: one dot per play, rearranged as the captions scroll past. */
export function Exhibit({ onOpenTool }: { onOpenTool: () => void }) {
  const { facts, failed, retry } = useFacts();
  return (
    <main className="ex">
      <header className="ex-head">
        <h1>
          <span className="ex-count">
            {facts ? num(facts.plays.count) : failed ? copy.NO_COUNT : '\u00a0'}
          </span>{' '}
          {copy.TITLE}
        </h1>
        <div className="ex-by">
          <p>
            <strong>{copy.AUTHOR}</strong>
            {facts && ` ${copy.byline(facts)}`}
          </p>
          <button type="button" className="ex-link" onClick={onOpenTool}>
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
        <div className="ex-wait" role={failed ? 'alert' : 'status'}>
          <p>{failed ? copy.LOAD_FAILED : copy.LOADING}</p>
          {failed && (
            <button type="button" className="ex-button" onClick={retry}>
              {copy.RETRY}
            </button>
          )}
        </div>
      )}
      <section className="ex-end">
        <button type="button" className="ex-button is-large" onClick={onOpenTool}>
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
  const steps = React.useMemo(() => copy.captions(facts), [facts]);
  const listRef = React.useRef<HTMLOListElement>(null);
  const active = useActiveStep(listRef);
  const [selected, setSelected] = React.useState<number | null>(null);
  return (
    <section className="ex-story" aria-label="The story">
      <Stage facts={facts} scene={steps[active].scene} selected={selected} onSelect={setSelected} />
      <ol className="ex-steps" ref={listRef}>
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === active ? 'step' : undefined}>
            <div className="ex-caption">
              <h2>
                {s.figure && <span className="ex-figure">{s.figure}</span>} {s.title}
              </h2>
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The last caption whose top has passed a line near the bottom of the window. */
function useActiveStep(ref: React.RefObject<HTMLOListElement>): number {
  const [active, setActive] = React.useState(0);
  React.useEffect(() => {
    const list = ref.current;
    if (!list || typeof IntersectionObserver === 'undefined') return;
    const texts = [...list.querySelectorAll('.ex-caption')];
    const LINE = 0.82;
    const update = () => {
      const passed = texts.filter((el) => el.getBoundingClientRect().top < window.innerHeight * LINE).length;
      setActive(Math.max(0, passed - 1));
    };
    // The area reaches far above the window, so every caption past the line stays inside it. A jump from
    // below the story to above it (the Home key) then still counts as a crossing.
    const observer = new IntersectionObserver(update, {
      rootMargin: `100000px 0px -${(1 - LINE) * 100}% 0px`,
    });
    texts.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ref]);
  return active;
}

function Made({ facts }: { facts: Facts }) {
  return (
    <section className="ex-made">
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
        <div className="ex-table" tabIndex={0} role="region" aria-label={copy.TABLE_TITLE}>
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
