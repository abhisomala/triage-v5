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
  onClearTestData: () => void;
  isBusy?: boolean;
}

export function StatsBar({
  urgentCount,
  totalCount,
  cachedAt,
  onRefresh,
  capped,
  secondsUntilRefresh,
  onLoadTestData,
  onClearTestData,
  isBusy,
}: StatsBarProps) {
  const { t, isDark, toggleTheme } = useTheme();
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

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  gap: '12px', padding: '10px 14px', backgroundColor: t.bgCard,
                  borderBottom: `1px solid ${t.border}`, flexShrink: 0, flexWrap: 'wrap' as const }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' as const, minWidth: 0 }}>
        <span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 500, fontSize: '13px',
                      color: urgentCount > 0 ? t.urgentBadge : t.textMuted }}>
          {urgentLabel}
        </span>
        <span style={{ color: t.border, fontSize: '14px' }}>·</span>
        <span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 500, fontSize: '13px',
                      color: t.textSecondary }}>
          {totalCount} total
        </span>
        {capped && (
          <span style={{ color: t.reviewBadge, fontSize: '11px', fontFamily: "'Geist Mono', monospace" }}>
            · 500+ items, showing top 500
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, flexWrap: 'wrap' as const, justifyContent: 'flex-end' }}>
        <span style={{ fontFamily: "'Geist Mono', monospace", fontWeight: 500, fontSize: '11px',
                      letterSpacing: '0.16em', textTransform: 'uppercase' as const,
                      color: t.textMuted }}>
          {timeLabel}
        </span>
        {secondsUntilRefresh !== undefined && (
          <span style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: '11px',
            color: t.textMuted,
            letterSpacing: '0.08em',
          }}>
            {secondsUntilRefresh}s
          </span>
        )}
        <button
          style={{
            border: `1px solid ${t.border}`,
            borderRadius: '6px',
            padding: '4px 10px',
            fontSize: '12px',
            cursor: 'pointer',
            fontFamily: "'Geist', sans-serif",
            transition: 'background-color 0.1s',
            color: t.textPrimary,
            backgroundColor: refreshHovered ? t.bgElevated : t.bgCard,
          }}
          onMouseEnter={() => setRefreshHovered(true)}
          onMouseLeave={() => setRefreshHovered(false)}
          onClick={onRefresh}
        >
          Refresh
        </button>
        <button
          style={{
            border: `1px solid ${t.border}`,
            borderRadius: '6px',
            padding: '4px 10px',
            fontSize: '12px',
            cursor: isBusy ? 'wait' : 'pointer',
            fontFamily: "'Geist', sans-serif",
            color: t.textPrimary,
            backgroundColor: t.bgMain,
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onLoadTestData}
        >
          Load Demo
        </button>
        <button
          style={{
            border: `1px solid ${t.border}`,
            borderRadius: '6px',
            padding: '4px 10px',
            fontSize: '12px',
            cursor: isBusy ? 'wait' : 'pointer',
            fontFamily: "'Geist', sans-serif",
            color: t.textSecondary,
            backgroundColor: 'transparent',
            opacity: isBusy ? 0.6 : 1,
          }}
          disabled={isBusy}
          onClick={onClearTestData}
        >
          Clear
        </button>
        <button
          style={{
            border: `1px solid ${t.border}`,
            borderRadius: '6px',
            padding: '4px 10px',
            fontSize: '12px',
            cursor: 'pointer',
            fontFamily: "'Geist', sans-serif",
            color: t.textPrimary,
            backgroundColor: t.bgElevated,
          }}
          onClick={toggleTheme}
          aria-label="Toggle light mode"
        >
          {isDark ? 'Light' : 'Dark'}
        </button>
      </div>
    </div>
  );
}
