import type { ReactNode } from 'react';

interface LoadingScreenProps {
  label?: string;
  detail?: string | null;
  progress?: number | null;
  action?: ReactNode;
}

export default function LoadingScreen({
  label,
  detail,
  progress,
  action,
}: LoadingScreenProps) {
  const determinate = typeof progress === 'number';
  const clamped = determinate ? Math.max(0, Math.min(100, progress)) : 0;
  const messageMode = Boolean(action);
  return (
    <div
      className={`loading-screen${messageMode ? ' is-message' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="loading-inner">
        <p className="loading-brand">Filmstory</p>
        {label ? <p className="loading-label">{label}</p> : null}
        {detail ? <p className="loading-detail">{detail}</p> : null}
        <div
          className={`loading-track${determinate ? ' is-determinate' : ''}`}
          role={determinate ? 'progressbar' : undefined}
          aria-valuemin={determinate ? 0 : undefined}
          aria-valuemax={determinate ? 100 : undefined}
          aria-valuenow={determinate ? Math.round(clamped) : undefined}
          aria-label={determinate ? 'Loading your film archive' : 'Loading'}
        >
          <i style={determinate ? { width: `${clamped}%` } : undefined} />
        </div>
        {action ? <div className="loading-action">{action}</div> : null}
      </div>
    </div>
  );
}
