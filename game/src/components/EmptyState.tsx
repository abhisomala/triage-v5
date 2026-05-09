import { useTheme } from '../utils/theme';

interface EmptyStateProps {
  type: 'loading' | 'error' | 'empty';
  message?: string;
  onRetry?: () => void;
  onRefresh?: () => void;
}

export function EmptyState({ type, message, onRetry, onRefresh }: EmptyStateProps) {
  const { t } = useTheme();

  const btn = {
    marginTop: '12px',
    backgroundColor: t.bgElevated,
    color: t.textPrimary,
    border: `1px solid ${t.border}`,
    borderRadius: '6px',
    padding: '8px 18px',
    fontSize: '13px',
    cursor: 'pointer',
    fontFamily: 'inherit',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                  justifyContent: 'center', height: '100vh', backgroundColor: t.bgMain,
                  color: t.textSecondary, gap: '8px', padding: '32px', textAlign: 'center' as const }}>
      {type === 'loading' && (
        <>
          <p style={{ fontSize: '16px', fontWeight: '600', color: t.textPrimary, margin: 0 }}>
            Loading queue...
          </p>
          <p style={{ fontSize: '13px', color: t.textMuted, margin: 0, maxWidth: '260px' }}>
            Fetching and scoring reports.
          </p>
        </>
      )}
      {type === 'error' && (
        <>
          <p style={{ fontSize: '16px', fontWeight: '600', color: t.textPrimary, margin: 0 }}>
            Something went wrong
          </p>
          <p style={{ fontSize: '13px', color: t.textMuted, margin: 0, maxWidth: '260px' }}>
            {message ?? 'Could not load the queue.'}
          </p>
          {onRetry && <button style={btn} onClick={onRetry}>Try Again</button>}
        </>
      )}
      {type === 'empty' && (
        <>
          <p style={{ fontSize: '16px', fontWeight: '600', color: t.textPrimary, margin: 0 }}>
            Queue is clear
          </p>
          <p style={{ fontSize: '13px', color: t.textMuted, margin: 0, maxWidth: '260px' }}>
            No reported items need review right now.
          </p>
          {onRefresh && <button style={btn} onClick={onRefresh}>Refresh</button>}
        </>
      )}
    </div>
  );
}
