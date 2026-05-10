import { useState } from 'preact/hooks';
import { useTheme } from '../utils/theme';

interface StatsBarProps {
  urgentCount: number;
  totalCount: number;
  cachedAt: number;
  onRefresh: () => void;
}

export function StatsBar({ urgentCount, totalCount, cachedAt, onRefresh }: StatsBarProps) {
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

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 20px', backgroundColor: t.bgCard,
                  borderBottom: `1px solid ${t.border}`, flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' as const }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="22" height="22"
               style={{ color: t.accent, flexShrink: 0 }}>
            <rect x="6"  y="14" width="52" height="10" rx="3" fill="currentColor"/>
            <rect x="14" y="28" width="36" height="10" rx="3" fill="currentColor" opacity=".75"/>
            <rect x="22" y="42" width="20" height="10" rx="3" fill="currentColor" opacity=".5"/>
          </svg>
          <span style={{ fontFamily: 'Geist, sans-serif', fontWeight: 600, fontSize: '16px',
                         letterSpacing: '-0.04em', color: t.accent }}>
            Triage
          </span>
        </div>
        <span style={{ color: t.border, fontSize: '14px' }}>·</span>
        <span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 500, fontSize: '13px',
                       color: urgentCount > 0 ? t.urgentBadge : t.textMuted }}>
          {urgentLabel}
        </span>
        <span style={{ color: t.border, fontSize: '14px' }}>·</span>
        <span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 500, fontSize: '13px',
                       color: t.textSecondary }}>
          {totalCount} total
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
        <span style={{ fontFamily: "'Geist Mono', monospace", fontWeight: 500, fontSize: '11px',
                       letterSpacing: '0.16em', textTransform: 'uppercase' as const,
                       color: t.textMuted }}>
          {timeLabel}
        </span>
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
      </div>
    </div>
  );
}
