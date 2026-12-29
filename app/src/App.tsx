import React from 'react';

const TOOL_HASH = '#tool';

const Exhibit = React.lazy(() => import('./exhibit/Exhibit').then((m) => ({ default: m.Exhibit })));
const Tool = React.lazy(() => import('./Tool'));

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** Two screens, linkable by hash: the exhibition (default) and #tool, where you load your own export. */
export default function App() {
  const inTool = React.useSyncExternalStore(subscribe, () => window.location.hash === TOOL_HASH);

  const screen = React.useRef<HTMLDivElement>(null);
  const shown = React.useRef(inTool);

  React.useLayoutEffect(() => {
    if (inTool) window.scrollTo(0, 0);
    // The button that switched screens is gone, so move focus to the new one.
    if (shown.current !== inTool) screen.current?.focus({ preventScroll: true });
    shown.current = inTool;
  }, [inTool]);

  return (
    <div ref={screen} tabIndex={-1} className="outline-none">
      <React.Suspense
        fallback={
          <p className="p-6 text-sm text-ink-2" role="status">
            Loading…
          </p>
        }
      >
        {inTool ? (
          <Tool onClose={() => (window.location.hash = '')} />
        ) : (
          <Exhibit onOpenTool={() => (window.location.hash = TOOL_HASH)} />
        )}
      </React.Suspense>
    </div>
  );
}
