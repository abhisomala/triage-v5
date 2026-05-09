import { useState } from 'preact/hooks';
import { Tier } from '../utils/messages';

interface SeverityBadgeProps {
  tier: Tier;
  topReason: string;
}

const TIER_CONFIG: Record<Tier, { label: string; bg: string; color: string; border: string }> = {
  urgent: {
    label: 'Urgent',
    bg: '#450a0a',
    color: '#fca5a5',
    border: '#7f1d1d',
  },
  review: {
    label: 'Review',
    bg: '#422006',
    color: '#fdba74',
    border: '#7c2d12',
  },
  routine: {
    label: 'Routine',
    bg: '#111827',
    color: '#9ca3af',
    border: '#374151',
  },
};

// Feature J2: tooltip showing why this item was classified at this tier
export function SeverityBadge({ tier, topReason }: SeverityBadgeProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const config = TIER_CONFIG[tier];

  const tooltipText =
    tier === 'urgent'
      ? `Urgent: "${topReason}"`
      : tier === 'review'
      ? `Review: "${topReason}"`
      : `Routine report`;

  return (
    <div style={styles.wrapper}>
      <span
        style={{
          display: 'inline-block',
          backgroundColor: config.bg,
          color: config.color,
          border: `1px solid ${config.border}`,
          borderRadius: '4px',
          padding: '2px 7px',
          fontSize: '11px',
          fontWeight: '700',
          textTransform: 'uppercase' as const,
          letterSpacing: '0.5px',
          cursor: 'default',
          userSelect: 'none' as const,
        }}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        {config.label}
      </span>
      {showTooltip && (
        <div style={styles.tooltip}>
          {tooltipText}
        </div>
      )}
    </div>
  );
}

const styles = {
  wrapper: {
    position: 'relative' as const,
    display: 'inline-block',
  },
  tooltip: {
    position: 'absolute' as const,
    bottom: '130%',
    left: '0',
    backgroundColor: '#1f2937',
    color: '#e5e7eb',
    border: '1px solid #374151',
    borderRadius: '5px',
    padding: '5px 9px',
    fontSize: '11px',
    whiteSpace: 'nowrap' as const,
    zIndex: 10,
    boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
    pointerEvents: 'none' as const,
  },
};
