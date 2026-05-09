import { useState } from 'preact/hooks';
import { useTheme } from '../utils/theme';

interface StatsBarProps {
  urgentCount: number;
  totalCount: number;
  cachedAt: number;
  onRefresh: () => void;
}

export function StatsBar({ urgentCount, totalCount, cachedAt, onRefresh }: StatsBarProps) {
  const { t, isDark, toggleTheme } = useTheme();
  const [refreshHovered, setRefreshHovered] = useState(false);
  const [themeHovered, setThemeHovered] = useState(false);

  const minutesAgo = Math.floor((Date.now() - cachedAt) / 60000);
  const timeLabel =
    minutesAgo < 1 ? 'just now'
    : minutesAgo === 1 ? '1 min ago'
    : `${minutesAgo} min ago`;

  const urgentLabel =
    urgentCount === 0 ? 'No urgent items'
    : urgentCount === 1 ? '1 item needs immediate attention'
    : `${urgentCount} items need immediate attention`;

  const btnBase = {
    border: `1px solid ${t.border}`,
    borderRadius: '6px',
    padding: '4px 10px',
    fontSize: '12px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'background-color 0.1s',
    color: t.textPrimary,
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 16px', backgroundColor: t.bgCard,
                  borderBottom: `1px solid ${t.borderSubtle}`, flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' as const }}>
        <span style={{ fontWeight: '700', fontSize: '15px', color: t.textPrimary, letterSpacing: '-0.3px' }}>
          Triage
        </span>
        <span style={{ color: t.border, fontSize: '14px' }}>·</span>
        <span style={{ fontWeight: '600', fontSize: '13px',
                       color: urgentCount > 0 ? '#ef4444' : t.textMuted }}>
          {urgentLabel}
        </span>
        <span style={{ color: t.border, fontSize: '14px' }}>·</span>
        <span style={{ color: t.textSecondary, fontSize: '13px' }}>{totalCount} total in queue</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
        <span style={{ color: t.textMuted, fontSize: '12px' }}>Updated {timeLabel}</span>

        <button
          style={{ ...btnBase, backgroundColor: themeHovered ? t.bgElevated : t.bgMain }}
          onMouseEnter={() => setThemeHovered(true)}
          onMouseLeave={() => setThemeHovered(false)}
          onClick={toggleTheme}
          aria-label="Toggle light/dark mode"
        >
          {isDark ? 'Light' : 'Dark'}
        </button>

        <button
          style={{ ...btnBase, backgroundColor: refreshHovered ? t.bgElevated : t.bgCard }}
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
