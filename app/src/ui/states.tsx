export function LoadingState({ label }: { label: string }) {
  return (
    <div className="tj-state" role="status">
      <span className="tj-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({
  title,
  detail,
  onRetry,
  retryLabel,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className="tj-state tj-state-error" role="alert">
      <p className="tj-state-title">{title}</p>
      {detail && <p className="tj-state-detail">{detail}</p>}
      {onRetry && (
        <Button className="self-center!" onClick={onRetry}>
          {retryLabel ?? 'Try again'}
        </Button>
      )}
    </div>
  );
}

import React from 'react';
import { Button, FileInput, Kicker } from './primitives';
import { useAppStore } from '../state/store';

export function Onboarding() {
  const loadDemo = useAppStore((s) => s.loadDemo);
  const loadFiles = useAppStore((s) => s.loadFiles);
  const setView = useAppStore((s) => s.setView);
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className="tj-onboard">
      <Kicker>Private: it runs in your browser</Kicker>
      <p className="tj-onboard-title">Your own listening, told the same way.</p>
      <p className="tj-onboard-body">
        Open the demo, or pick your own Spotify export: the ZIP as it came, or its streaming history JSON
        files (select them all together, they combine into one timeline). Everything is read in this tab.
        Nothing is uploaded.
      </p>
      <div className="tj-onboard-actions">
        <Button onClick={loadDemo}>Open the demo</Button>
        <Button variant="ghost" onClick={() => inputRef.current?.click()}>
          Import your export
        </Button>
        <FileInput
          inputRef={inputRef}
          label="Choose your Spotify export ZIP or streaming history JSON files"
          accept=".json,.zip,application/json,application/zip"
          onFiles={(fs) => void loadFiles(fs)}
        />
      </div>
      <button type="button" className="tj-guidelink" onClick={() => setView('guide')}>
        How to get your Spotify export
      </button>
      <div className="tj-onboard-views">
        <p className="tj-onboard-views-label">What you will see</p>
        <ul>
          {ONBOARD_VIEWS.map(([name, line]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const ONBOARD_VIEWS: Array<[string, string]> = [
  ['Story', 'One scroll through your years: who led, who came back, how you listen.'],
  ['Month by month', 'Hours per month and the artists who topped each one.'],
  ['Habits', 'Hours of the day year by year, weekdays, new names and skips.'],
  ['Origins and genres', 'Where your artists come from and what they play, if you turn the lookup on.'],
];
