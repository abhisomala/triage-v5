import { useState } from 'preact/hooks';
import { Tier } from '../utils/messages';
import { useTheme } from '../utils/theme';

interface SeverityBadgeProps {
  tier: Tier;
  topReason: string;
}

export function SeverityBadge({ tier, topReason }: SeverityBadgeProps) {
  const { t } = useTheme();
  const [showTooltip, setShowTooltip] = useState(false);

  const bg     = tier === 'urgent' ? t.urgentBg     : tier === 'review' ? t.reviewBg     : t.routineBg;
  const color  = tier === 'urgent' ? t.urgentBadge  : tier === 'review' ? t.reviewBadge  : t.routineBadge;
  const border = tier === 'urgent' ? t.urgentBorder : tier === 'review' ? t.reviewBorder : t.routineBorder;
  const label  = tier === 'urgent' ? 'Urgent' : tier === 'review' ? 'Review' : 'Routine';

  const tooltipText =
    tier === 'urgent' ? `Urgent: "${topReason}"`
    : tier === 'review' ? `Review: "${topReason}"`
    : 'Routine report';

  return (
    <div style={{ position: 'relative' as const, display: 'inline-block' }}>
      <span
        style={{
          display: 'inline-block',
          backgroundColor: bg,
          color,
          border: `1px solid ${border}`,
          borderRadius: '20px',
          padding: '2px 10px',
          fontFamily: "'Geist Mono', monospace",
          fontSize: '11px',
          fontWeight: 500,
          textTransform: 'uppercase' as const,
          letterSpacing: '0.14em',
          cursor: 'default',
          userSelect: 'none' as const,
        }}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        {label}
      </span>
      {showTooltip && (
        <div style={{
          position: 'absolute' as const,
          bottom: '130%',
          left: '0',
          backgroundColor: t.bgElevated,
          color: t.textPrimary,
          border: `1px solid ${t.border}`,
          borderRadius: '5px',
          padding: '5px 9px',
          fontFamily: "'Geist', sans-serif",
          fontSize: '11px',
          whiteSpace: 'nowrap' as const,
          zIndex: 10,
          boxShadow: t.cardShadow,
          pointerEvents: 'none' as const,
        }}>
          {tooltipText}
        </div>
      )}
    </div>
  );
}
