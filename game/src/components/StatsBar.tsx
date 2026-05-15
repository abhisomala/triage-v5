import { useState } from 'preact/hooks';
import { useTheme } from '../utils/theme';

interface StatsBarProps {
  urgentCount: number;
  totalCount: number;
  cachedAt: number;
  onRefresh: () => void;
  capped: boolean;
  secondsUntilRefresh: number;
  onLoadTestData: () => void;
  onScanRecentPosts: () => void;
  onClearTestData: () => void;
  onSendTestDigest: () => void;
  isBusy?: boolean;
  compact?: boolean;
}

export function StatsBar({
  urgentCount,
  totalCount,
  cachedAt,
  onRefresh,
  capped,
  secondsUntilRefresh,
  onLoadTestData,
  onScanRecentPosts,
  onClearTestData,
  onSendTestDigest,
  isBusy,
  compact,
}: StatsBarProps) {
  const { t } = useTheme();
  const [refreshHovered, setRefreshHovered] = useState(false);

  const minutesAgo = Math.floor((Date.now() - cachedAt) / 60000);
  const timeLabel =
    minutesAgo < 1 ? 'just now'
    : minutesAgo === 1 ? '1 min ago'
    : `${minutesAgo} min ago`;

  const urgentLabel =
    urgentCount === 0 ? 'No urgent items'
    : urgentCount === 1 ? '1 item needs attention'
    : `${urgentCount} items need attention`;

  const buttonBase = {
    border: `1px solid ${t.border}`,
    borderRadius: '6px',
    padding: compact ? '7px 8px' : '6px 10px',
    fontSize: '12px',
    fontFamily: "'Geist', sans-serif",
    minWidth: 0,
    whiteSpace: 'nowrap' as const,
    color: t.textPrimary,
    backgroundColor: t.bgElevated,
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: compact ? 'stretch' : 'center',
      justifyContent: 'space-between',
      gap: compact ? '8px' : '12px',
      padding: compact ? '10px' : '10px 14px',
      backgroundColor: t.bgCard,
      borderBottom: `1px solid ${t.border}`,
      flexShrink: 0,
      flexWrap: 'wrap' as const,
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: compact ? '7px' : '10px',
        flexWrap: 'wrap' as const,
        minWidth: compact ? '100%' : 0,
      }}>
        <span style={{
          fontFamily: "'Geist', sans-serif",
          fontWeight: 600,
          fontSize: '13px',
          color: urgentCount > 0 ? t.urgentBadge : t.textMuted,
        }}>
          {urgentLabel}
        </span>
        <span style={{ color: t.border, fontSize: '14px' }}>|</span>
        <span style={{
          fontFamily: "'Geist', sans-serif",
          fontWeight: 500,
          fontSize: '13px',
          color: t.textSecondary,
        }}>
          {totalCount} total
        </span>
        {capped && (
          <span style={{ color: t.reviewBadge, fontSize: '11px', fontFamily: "'Geist Mono', monospace" }}>
            500+ items, showing top 500
          </span>
        )}
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : 'auto auto repeat(5, minmax(92px, auto))',
        alignItems: 'center',
        gap: '8px',
        flex: compact ? '1 1 100%' : '0 1 auto',
        minWidth: compact ? '100%' : 'min(100%, 460px)',
      }}>
        <span style={{
          fontFamily: "'Geist Mono', monospace",
          fontWeight: 500,
          fontSize: '11px',
          letterSpacing: '0.08em',
          textTransform: 'uppercase' as const,
          color: t.textMuted,
          whiteSpace: 'nowrap' as const,
          gridColumn: compact ? 'span 1' : undefined,
        }}>
          {timeLabel}
        </span>
        <span style={{
          fontFamily: "'Geist Mono', monospace",
          fontSize: '11px',
          color: t.textMuted,
          letterSpacing: '0.08em',
          textAlign: compact ? 'right' as const : 'left' as const,
          whiteSpace: 'nowrap' as const,
          gridColumn: compact ? 'span 1' : undefined,
        }}>
          {secondsUntilRefresh}s refresh
        </span>
        <button
          style={{
            ...buttonBase,
            cursor: 'pointer',
            transition: 'background-color 0.1s',
            backgroundColor: refreshHovered ? t.bgCardHover : t.bgElevated,
          }}
          onMouseEnter={() => setRefreshHovered(true)}
          onMouseLeave={() => setRefreshHovered(false)}
          onClick={onRefresh}
        >
          Refresh
        </button>
        <button
          style={{
            ...buttonBase,
            cursor: isBusy ? 'wait' : 'pointer',
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onLoadTestData}
        >
          Demo Data
        </button>
        <button
          style={{
            ...buttonBase,
            cursor: isBusy ? 'wait' : 'pointer',
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onScanRecentPosts}
        >
          Scan Posts
        </button>
        <button
          style={{
            ...buttonBase,
            cursor: isBusy ? 'wait' : 'pointer',
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onClearTestData}
        >
          Clear
        </button>
        <button
          style={{
            ...buttonBase,
            cursor: isBusy ? 'wait' : 'pointer',
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onSendTestDigest}
        >
          Test Digest
        </button>
      </div>
    </div>
  );
}
