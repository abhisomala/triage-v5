import { useState } from 'preact/hooks';
import { ScoredQueueItem, sendToDevvit } from '../utils/messages';
import { useTheme } from '../utils/theme';
import { SeverityBadge } from './SeverityBadge';

interface QueueCardProps {
  item: ScoredQueueItem;
}

export function QueueCard({ item }: QueueCardProps) {
  const { t } = useTheme();
  const [cardHovered, setCardHovered] = useState(false);
  const [btnHovered, setBtnHovered] = useState(false);
  const [btnActive, setBtnActive] = useState(false);

  const minutesOld = Math.floor((Date.now() - item.createdAt) / 60000);
  const ageLabel =
    minutesOld < 60 ? `${minutesOld}m ago` : `${Math.floor(minutesOld / 60)}h ago`;

  const tierBorderColor =
    item.tier === 'urgent' ? t.urgentBadge
    : item.tier === 'review' ? t.reviewBadge
    : 'transparent';

  const handleOpen = () => {
    sendToDevvit({ type: 'NAVIGATE', url: item.permalink });
  };

  return (
    <div
      style={{
        border: `1px solid ${t.border}`,
        borderRadius: '10px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '6px',
        transition: 'background-color 0.1s, border-color 0.1s',
        cursor: 'default',
        backgroundColor: cardHovered ? t.bgCardHover : t.bgCard,
        borderLeft: `3px solid ${tierBorderColor}`,
        boxShadow: t.cardShadow,
      }}
      onMouseEnter={() => setCardHovered(true)}
      onMouseLeave={() => setCardHovered(false)}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <SeverityBadge tier={item.tier} topReason={item.topReason} />
        <span style={{ fontFamily: "'Geist Mono', monospace", color: t.textMuted, fontSize: '11px' }}>
          {ageLabel}
        </span>
      </div>
      <p style={{ fontFamily: "'Geist', sans-serif", color: t.textPrimary, fontSize: '14px',
                  fontWeight: 500, margin: 0, lineHeight: '1.4',
                  display: '-webkit-box', WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }}>
        {item.title}
      </p>
      <p style={{ fontFamily: "'Geist Mono', monospace", color: t.textSecondary, fontSize: '12px',
                  fontWeight: 400, margin: 0, fontStyle: 'italic',
                  whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {item.topReason}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '2px' }}>
          <span style={{ fontFamily: "'Geist Mono', monospace", color: t.textMuted, fontSize: '11px' }}>
            u/{item.author}
          </span>
          {item.lastSeenAt ? (
            <span style={{ fontFamily: "'Geist Mono', monospace", color: t.textMuted, fontSize: '10px' }}>
              Seen {Math.floor((Date.now() - item.lastSeenAt) / 60000)}m ago
            </span>
          ) : (
            <span style={{ fontFamily: "'Geist Mono', monospace", color: '#16a34a', fontSize: '10px', fontWeight: 500 }}>
              Unreviewed
            </span>
          )}
        </div>
        <button
          style={{
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            padding: '6px 14px',
            fontFamily: "'Geist', sans-serif",
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background-color 0.1s, transform 0.08s',
            backgroundColor: btnHovered ? t.buttonHover : t.buttonBg,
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
