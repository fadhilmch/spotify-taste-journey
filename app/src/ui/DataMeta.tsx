import { coverageLabel, looksLikePartialHistory } from '../data/coverage';
import { leftOutText } from '../data/cleanup';
import { leftOutPlays, useAppStore } from '../state/store';

/**
 * What was loaded, in one line, with the full reading notes behind a
 * disclosure. The story stays at the top of the page; the details stay
 * one tap away.
 */
export function DataMeta() {
  const parseInfo = useAppStore((s) => s.parseInfo);
  const fileReports = useAppStore((s) => s.fileReports);
  const fileName = useAppStore((s) => s.fileName);
  const setView = useAppStore((s) => s.setView);
  const fullImport = useAppStore((s) => s.fullImport);
  const leftOut = useAppStore(leftOutPlays);
  const zone = useAppStore((s) => s.zone);
  const setCleaning = useAppStore((s) => s.setCleaning);
  // The story comes first, so it asks; the other pages only keep the way back.
  const asks = useAppStore((s) => s.view === 'story');
  if (!parseInfo) return null;

  const summary = [
    `${parseInfo.eventCount.toLocaleString()} plays`,
    parseInfo.firstTs && parseInfo.lastTs
      ? [...new Set([parseInfo.firstTs, parseInfo.lastTs].map((ts) => coverageLabel(ts, zone)))].join(' to ')
      : null,
    'read in this tab, never uploaded',
  ]
    .filter(Boolean)
    .join(', ');

  const notHistory = (fileReports ?? []).filter((r) => r.status === 'not-history');
  const unreadable = (fileReports ?? []).filter((r) => r.status === 'unreadable');
  const names = (list: typeof notHistory) =>
    list
      .slice(0, 4)
      .map((r) => r.name)
      .join(', ') + (list.length > 4 ? `, +${list.length - 4} more` : '');

  return (
    <>
      <details className="tj-meta">
        <summary>
          <span className="tj-meta-line">{summary}</span>
          <span className="tj-meta-how">How this was read</span>
        </summary>
        <div className="tj-meta-body">
          <p>
            {fileName ? `Loaded ${fileName}. ` : ''}
            {(parseInfo.eventCount + leftOut).toLocaleString()} plays read
            {parseInfo.files && parseInfo.files > 1 ? ` from ${parseInfo.files} history files` : ''}
            {parseInfo.format
              ? ` (${parseInfo.format === 'extended' ? 'extended' : 'legacy'} export)`
              : ' (extended and legacy exports combined)'}
            {parseInfo.skipped > 0
              ? `, ${parseInfo.skipped.toLocaleString()} non-music or invalid rows skipped`
              : ''}
            {(parseInfo.duplicates ?? 0) > 0
              ? `, ${parseInfo.duplicates!.toLocaleString()} duplicate rows merged`
              : ''}
            {(parseInfo.crossPackageDuplicates ?? 0) > 0
              ? `, ${parseInfo.crossPackageDuplicates!.toLocaleString()} plays already in your extended history removed`
              : ''}
            .{' '}
            {leftOut > 0
              ? `${leftOutText(leftOut)}, so every page counts the other ${parseInfo.eventCount.toLocaleString()}. `
              : ''}
            Months are read in {zone.replace(/_/g, ' ')} time, like every other page. Parsed in this browser
            tab and never uploaded. Only listening fields are read: time, track, artist, album, milliseconds
            played, how a play started and ended, skipped, shuffle, offline and platform. Anything else in the
            export is ignored.
          </p>
          <p>
            <button type="button" className="tj-linkbtn" onClick={() => setView('method')}>
              How this is counted
            </button>
          </p>
          {notHistory.length > 0 && (
            <p>
              {notHistory.length === 1
                ? '1 file had no listening history and was skipped: '
                : `${notHistory.length} files had no listening history and were skipped: `}
              {names(notHistory)}.
            </p>
          )}
          {unreadable.length > 0 && (
            <p>
              {unreadable.length === 1
                ? '1 file could not be read as JSON and was skipped: '
                : `${unreadable.length} files could not be read as JSON and were skipped: `}
              {names(unreadable)}.
            </p>
          )}
        </div>
      </details>
      {fullImport && (
        <p className="tj-note">
          {(leftOut > 0 || asks) && (
            <span id="tj-leaveout-h">
              {leftOut > 0 ? `${leftOutText(leftOut)}.` : "Children's songs or sleep sounds in here?"}{' '}
            </span>
          )}
          <button
            type="button"
            id="tj-leaveout-open"
            className="tj-guidelink"
            aria-describedby={leftOut > 0 || asks ? 'tj-leaveout-h' : undefined}
            onClick={() => setCleaning(true)}
          >
            {leftOut > 0 ? 'Change or restore' : 'Leave some plays out'}
          </button>
        </p>
      )}
      {looksLikePartialHistory(fullImport ?? parseInfo) && (
        <p className="tj-note">
          This looks like Spotify&apos;s 1-year Account data export. Request the Extended streaming history
          package for your full history (see the guide).
        </p>
      )}
    </>
  );
}
