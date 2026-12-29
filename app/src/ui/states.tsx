import { Button } from './primitives';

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
