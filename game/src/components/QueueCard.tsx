import { useState } from 'preact/hooks';
import { ScoredQueueItem, sendToDevvit } from '../utils/messages';
import { useTheme } from '../utils/theme';
import { SeverityBadge } from './SeverityBadge';

interface QueueCardProps {
  item: ScoredQueueItem;
}

const TIER_LEFT_BORDER: Record<string, string> = {
  urgent: '#ef4444',
  review: '#f97316',
  routine: 'transparent',
};

export function QueueCard({ item }: QueueCardProps) {
  const { t } = useTheme();
  const [cardHovered, setCardHovered] = useState(false);
  const [btnHovered, setBtnHovered] = useState(false);
  const [btnActive, setBtnActive] = useState(false);

  const minutesOld = Math.floor((Date.now() - item.createdAt) / 60000);
  const ageLabel =
    minutesOld < 60 ? `${minutesOld}m ago` : `${Math.floor(minutesOld / 60)}h ago`;

  const handleOpen = () => {
    sendToDevvit({ type: 'NAVIGATE', url: item.permalink });
  };

  return (
    <div
      style={{
        border: `1px solid ${cardHovered ? t.border : t.borderSubtle}`,
        borderRadius: '8px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '6px',
        transition: 'background-color 0.1s, border-color 0.1s',
        cursor: 'default',
        backgroundColor: cardHovered ? t.bgCardHover : t.bgCard,
        borderLeft: `3px solid ${TIER_LEFT_BORDER[item.tier] ?? 'transparent'}`,
      }}
      onMouseEnter={() => setCardHovered(true)}
      onMouseLeave={() => setCardHovered(false)}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <SeverityBadge tier={item.tier} topReason={item.topReason} />
        <span style={{ color: t.textMuted, fontSize: '11px' }}>{ageLabel}</span>
      </div>
      <p style={{ color: t.textPrimary, fontSize: '13px', fontWeight: '500', margin: 0,
                  lineHeight: '1.4', display: '-webkit-box', WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }}>
        {item.title}
      </p>
      <p style={{ color: t.textSecondary, fontSize: '12px', margin: 0, fontStyle: 'italic',
                  whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {item.topReason}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '2px' }}>
          <span style={{ color: t.textMuted, fontSize: '11px' }}>u/{item.author}</span>
          {item.lastSeenAt ? (
            <span style={{ color: t.textMuted, fontSize: '10px' }}>
              Seen {Math.floor((Date.now() - item.lastSeenAt) / 60000)}m ago
            </span>
          ) : (
            <span style={{ color: '#16a34a', fontSize: '10px', fontWeight: '600' }}>Unreviewed</span>
          )}
        </div>
        <button
          style={{
            color: '#fff',
            border: 'none',
            borderRadius: '5px',
            padding: '4px 10px',
            fontSize: '11px',
            fontWeight: '600',
            cursor: 'pointer',
            fontFamily: 'inherit',
            transition: 'background-color 0.1s, transform 0.08s',
            backgroundColor: btnActive ? '#1e3a8a' : btnHovered ? '#2563eb' : '#1d4ed8',
            transform: btnActive ? 'scale(0.97)' : 'scale(1)',
          }}
          onMouseEnter={() => setBtnHovered(true)}
          onMouseLeave={() => { setBtnHovered(false); setBtnActive(false); }}
          onMouseDown={() => setBtnActive(true)}
          onMouseUp={() => setBtnActive(false)}
          onClick={handleOpen}
        >
          Open Post
        </button>
      </div>
    </div>
  );
}
