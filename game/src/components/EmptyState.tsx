import { useEffect } from 'preact/hooks';
import { useTheme } from '../utils/theme';
import logoUrl from '../assets/icon.png';

interface EmptyStateProps {
  type: 'loading' | 'error' | 'empty';
  message?: string;
  onRetry?: () => void;
  onRefresh?: () => void;
  onLoadDemoData?: () => void;
  allActioned?: boolean;
}

export function EmptyState({ type, message, onRetry, onRefresh, onLoadDemoData, allActioned }: EmptyStateProps) {
  const { t } = useTheme();

  useEffect(() => {
    if (type !== 'empty' || !allActioned) return;
    const style = document.createElement('style');
    style.id = 'triage-celebration-style';
    style.textContent = `
      @keyframes triage-logo-pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.08); }
      }
    `;
    document.head.appendChild(style);
    return () => {
      const el = document.getElementById('triage-celebration-style');
      if (el) el.parentNode?.removeChild(el);
    };
  }, [type, allActioned]);

  const btn = {
    backgroundColor: t.buttonBg,
    color: '#fff' as const,
    border: 'none',
    borderRadius: '6px',
    padding: '8px 18px',
    fontSize: '13px',
    cursor: 'pointer',
    fontFamily: "'Geist', sans-serif",
  };

  if (type === 'loading') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                    justifyContent: 'center', height: '100vh', backgroundColor: t.bgMain,
                    gap: '8px', padding: '32px', textAlign: 'center' as const }}>
        <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '16px', fontWeight: '600',
                    color: t.textPrimary, margin: 0 }}>
          Loading queue...
        </p>
        <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '13px', color: t.textMuted,
                    margin: 0, maxWidth: '260px' }}>
          Fetching and scoring reports.
        </p>
      </div>
    );
  }

  if (type === 'error') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                    justifyContent: 'center', height: '100vh', backgroundColor: t.bgMain,
                    gap: '8px', padding: '32px', textAlign: 'center' as const }}>
        <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '16px', fontWeight: '600',
                    color: t.textPrimary, margin: 0 }}>
          Something went wrong
        </p>
        <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '13px', color: t.textMuted,
                    margin: 0, maxWidth: '260px' }}>
          {message ?? 'Could not load the queue.'}
        </p>
        {onRetry && <button style={btn} onClick={onRetry}>Try Again</button>}
      </div>
    );
  }

  // Celebration variant — shown when all items were actioned during this session
  if (allActioned) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                    justifyContent: 'center', minHeight: '100vh', backgroundColor: t.bgMain,
                    padding: '40px 32px', overflowY: 'auto' as const }}>
        <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                      gap: '16px', maxWidth: '380px', width: '100%', textAlign: 'center' as const }}>
          

          <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '18px', fontWeight: '600',
                      color: t.textPrimary, margin: 0 }}>
            Queue cleared
          </p>
          <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '13px', color: t.textSecondary,
                      margin: 0, lineHeight: '1.6' }}>
            All reports have been reviewed.<br />
            Your community is in good shape.
          </p>
          <p style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', color: t.textMuted,
                      margin: 0 }}>
            Triage checks for new reports every 5 minutes.
          </p>
          {onRefresh && <button style={btn} onClick={onRefresh}>Refresh</button>}
        </div>
      </div>
    );
  }

  // type === 'empty' — onboarding state shown on fresh subreddits
  return (
    <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                  justifyContent: 'center', minHeight: '100vh', backgroundColor: t.bgMain,
                  padding: '40px 32px', overflowY: 'auto' as const }}>
      <div style={{ display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
                    gap: '24px', maxWidth: '380px', width: '100%' }}>

        <img
          src={logoUrl}
          alt="Triage"
          style={{ width: '40px', height: '40px', borderRadius: '10px', flexShrink: 0 }}
        />

        {/* Heading + description */}
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '8px',
                      textAlign: 'center' as const }}>
          <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '18px', fontWeight: '600',
                      color: t.textPrimary, margin: 0 }}>
            Your mod queue is clear
          </p>
          <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '13px', color: t.textSecondary,
                      margin: 0, lineHeight: '1.6' }}>
            Triage automatically surfaces urgent reports first when they arrive.
            New reports are checked every 5 minutes.
          </p>
        </div>

        {/* Divider */}
        <div style={{ width: '100%', height: '1px', backgroundColor: t.border }} />

        {/* Tier legend */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
          <p style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', fontWeight: '600',
                      textTransform: 'uppercase' as const, letterSpacing: '0.12em',
                      color: t.textMuted, margin: '0 0 12px' }}>
            How Triage Classifies Reports
          </p>

          {/* Urgent row */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '6px 0' }}>
            <div style={{ width: '3px', minHeight: '14px', backgroundColor: t.urgentBadge,
                          borderRadius: '2px', flexShrink: 0, marginTop: '1px' }} />
            <div>
              <span style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', fontWeight: '600',
                             textTransform: 'uppercase' as const, letterSpacing: '0.1em',
                             color: t.urgentBadge }}>Urgent</span>
              <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '12px', color: t.textSecondary,
                          margin: '3px 0 0', lineHeight: '1.5' }}>
                Threats, harassment, self-harm, doxxing, illegal content.
                Any report a moderator has already flagged.
              </p>
            </div>
          </div>

          {/* Review row */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '6px 0' }}>
            <div style={{ width: '3px', minHeight: '14px', backgroundColor: t.reviewBadge,
                          borderRadius: '2px', flexShrink: 0, marginTop: '1px' }} />
            <div>
              <span style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', fontWeight: '600',
                             textTransform: 'uppercase' as const, letterSpacing: '0.1em',
                             color: t.reviewBadge }}>Review</span>
              <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '12px', color: t.textSecondary,
                          margin: '3px 0 0', lineHeight: '1.5' }}>
                Misinformation, impersonation, NSFW violations, rule infractions.
              </p>
            </div>
          </div>

          {/* Routine row */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '6px 0' }}>
            <div style={{ width: '3px', minHeight: '14px', backgroundColor: t.border,
                          borderRadius: '2px', flexShrink: 0, marginTop: '1px' }} />
            <div>
              <span style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', fontWeight: '600',
                             textTransform: 'uppercase' as const, letterSpacing: '0.1em',
                             color: t.routineBadge }}>Routine</span>
              <p style={{ fontFamily: "'Geist', sans-serif", fontSize: '12px', color: t.textSecondary,
                          margin: '3px 0 0', lineHeight: '1.5' }}>
                Spam, reposts, wrong flair, low-priority reports.
              </p>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' as const, justifyContent: 'center' }}>
          {onLoadDemoData && (
            <button
              style={{ ...btn, backgroundColor: t.accent }}
              onClick={onLoadDemoData}
            >
              Load Demo Data
            </button>
          )}
          {onRefresh && <button style={btn} onClick={onRefresh}>Refresh</button>}
        </div>
      </div>
    </div>
  );
}
