import { useState, useEffect } from 'preact/hooks';
import { ScoredQueueItem, sendToDevvit, onDevvitMessage } from '../utils/messages';
import { useTheme } from '../utils/theme';

interface QueueCardProps {
  item: ScoredQueueItem;
  onModerated: (postId: string) => void;
  entranceIndex?: number;
}

export function QueueCard({ item, onModerated, entranceIndex }: QueueCardProps) {
  const { t } = useTheme();
  const [approveHovered, setApproveHovered] = useState(false);
  const [removeHovered, setRemoveHovered]   = useState(false);
  const [openHovered, setOpenHovered]       = useState(false);
  const [titleHovered, setTitleHovered]     = useState(false);
  const [moderating, setModerating] = useState<'approve' | 'remove' | null>(null);
  const [moderated, setModerated]   = useState<'approve' | 'remove' | null>(null);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    return onDevvitMessage((msg) => {
      if (msg.type === 'MODERATE_SUCCESS' && msg.postId === item.postId) {
        setModerated(msg.action);
        setModerating(null);
        setTimeout(() => {
          setFadeOut(true);
          setTimeout(() => {
            onModerated(item.postId);
          }, 300);
        }, 800);
      } else if (msg.type === 'MODERATE_ERROR' && msg.postId === item.postId) {
        setModerating(null);
      }
    });
  }, [item.postId]);

  const minutesOld = Math.floor((Date.now() - item.createdAt) / 60000);
  const ageLabel =
    minutesOld < 60
      ? `In queue ${minutesOld}m`
      : minutesOld < 1440
      ? `In queue ${Math.floor(minutesOld / 60)}h`
      : `In queue ${Math.floor(minutesOld / 1440)}d`;

  const ageColor =
    minutesOld > 360 ? t.urgentBadge :
    minutesOld > 120 ? t.reviewBadge :
    t.textMuted;

  const tierLabel      = item.tier === 'urgent' ? 'Urgent' : item.tier === 'review' ? 'Review' : 'Routine';
  const tierBadgeColor = item.tier === 'urgent' ? t.urgentBadge  : item.tier === 'review' ? t.reviewBadge  : t.routineBadge;
  const tierBg         = item.tier === 'urgent' ? t.urgentBg     : item.tier === 'review' ? t.reviewBg     : t.routineBg;
  const tierBorderCol  = item.tier === 'urgent' ? t.urgentBorder : item.tier === 'review' ? t.reviewBorder : t.routineBorder;
  const cardLeftBorder = item.tier === 'urgent' ? t.urgentBadge  : item.tier === 'review' ? t.reviewBadge  : t.border;

  return (
    <div style={{
      backgroundColor: t.bgCard,
      borderRadius: '10px',
      borderLeft: `4px solid ${cardLeftBorder}`,
      padding: '14px 16px',
      display: 'flex',
      flexDirection: 'column' as const,
      gap: '8px',
      position: 'relative' as const,
      opacity: fadeOut ? 0 : 1,
      transform: fadeOut ? 'translateX(-8px) scale(0.98)' : 'translateX(0) scale(1)',
      transition: 'opacity 0.3s ease, transform 0.3s ease',
      overflow: fadeOut ? 'hidden' as const : 'visible' as const,
      maxHeight: fadeOut ? '0' : 'none',
      animation: 'card-enter 0.2s ease both',
      animationDelay: `${Math.min(entranceIndex ?? 0, 10) * 40}ms`,
    }}>
      {/* Success overlay shown during the 800ms window before fade */}
      {moderated && !fadeOut && (
        <div style={{
          position: 'absolute' as const,
          top: 0, right: 0, bottom: 0, left: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: moderated === 'approve' ? 'rgba(26,127,55,0.15)' : 'rgba(185,28,28,0.15)',
          borderRadius: '10px',
          fontFamily: "'Geist', sans-serif",
          fontWeight: 600,
          fontSize: '14px',
          color: moderated === 'approve' ? t.buttonBg : '#ef4444',
        }}>
          {moderated === 'approve' ? 'Approved' : 'Removed'}
        </div>
      )}

      {/* Row 1 — badge + report count + age */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{
            borderRadius: '20px',
            padding: '2px 10px',
            fontFamily: "'Geist Mono', monospace",
            fontWeight: 600,
            fontSize: '11px',
            textTransform: 'uppercase' as const,
            letterSpacing: '0.14em',
            backgroundColor: tierBg,
            color: tierBadgeColor,
            border: `1px solid ${tierBorderCol}`,
            userSelect: 'none' as const,
          }}>
            {tierLabel}
          </span>
          {item.reportCount > 1 && (
            <span style={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: '11px',
              fontWeight: 600,
              color: t.textMuted,
              marginLeft: '6px',
            }}>
              {item.reportCount} reports
            </span>
          )}
        </div>
        <span style={{ fontFamily: "'Geist Mono', monospace", fontSize: '11px', color: ageColor }}>
          {ageLabel}
        </span>
      </div>

      {/* Row 2 — title (clickable) */}
      <p
        style={{
          fontFamily: "'Geist', sans-serif",
          fontWeight: 600,
          fontSize: '15px',
          color: titleHovered ? t.accent : t.textPrimary,
          lineHeight: '1.4',
          margin: 0,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical' as const,
          overflow: 'hidden',
          cursor: 'pointer',
          transition: 'color 0.15s ease',
        }}
        onMouseEnter={() => setTitleHovered(true)}
        onMouseLeave={() => setTitleHovered(false)}
        onClick={() => sendToDevvit({ type: 'NAVIGATE', url: item.permalink })}
      >
        {item.title}
      </p>

      {/* Row 3 — report reason */}
      <p style={{
        fontFamily: "'Geist', sans-serif",
        fontWeight: 400,
        fontSize: '12px',
        fontStyle: 'italic',
        color: t.textSecondary,
        margin: 0,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap' as const,
      }}>
        {item.topReason}
      </p>

      {/* Row 4 — footer */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Author + seen indicator */}
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '2px', minWidth: 0 }}>
          <span style={{ fontFamily: "'Geist', sans-serif", fontSize: '12px', color: t.textSecondary }}>
            u/{item.author}
          </span>
          {item.lastSeenAt ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{
                width: '6px', height: '6px', borderRadius: '50%',
                backgroundColor: t.textMuted, flexShrink: 0,
                display: 'inline-block',
              }} />
              <span style={{
                fontSize: '11px',
                fontFamily: "'Geist Mono', monospace",
                color: t.textMuted,
              }}>
                Seen {Math.floor((Date.now() - item.lastSeenAt) / 60000)}m ago
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{
                width: '6px', height: '6px', borderRadius: '50%',
                backgroundColor: t.accent, flexShrink: 0,
                display: 'inline-block',
              }} />
              <span style={{
                fontSize: '11px',
                fontFamily: "'Geist Mono', monospace",
                color: t.accent,
                fontWeight: 600,
              }}>
                Unreviewed
              </span>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {moderated ? (
            <span style={{
              fontFamily: "'Geist', sans-serif",
              fontSize: '12px',
              fontWeight: 600,
              color: moderated === 'approve' ? '#2ea043' : '#f87171',
            }}>
              {moderated === 'approve' ? 'Approved' : 'Removed'}
            </span>
          ) : (
            <>
              <button
                disabled={!!moderating}
                style={{
                  fontFamily: "'Geist', sans-serif",
                  fontWeight: 600,
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: moderating ? 'default' : 'pointer',
                  padding: '6px 14px',
                  color: '#ffffff',
                  backgroundColor: approveHovered && !moderating ? '#2ea043' : '#1a7f37',
                  opacity: moderating ? 0.6 : 1,
                  transition: 'background-color 0.1s',
                }}
                onMouseEnter={() => setApproveHovered(true)}
                onMouseLeave={() => setApproveHovered(false)}
                onClick={() => {
                  setModerating('approve');
                  sendToDevvit({ type: 'MODERATE', action: 'approve', postId: item.postId });
                }}
              >
                {moderating === 'approve' ? 'Approving...' : 'Approve'}
              </button>
              <button
                disabled={!!moderating}
                style={{
                  fontFamily: "'Geist', sans-serif",
                  fontWeight: 600,
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: moderating ? 'default' : 'pointer',
                  padding: '6px 14px',
                  color: '#ffffff',
                  backgroundColor: removeHovered && !moderating ? '#dc2626' : '#b91c1c',
                  opacity: moderating ? 0.6 : 1,
                  transition: 'background-color 0.1s',
                }}
                onMouseEnter={() => setRemoveHovered(true)}
                onMouseLeave={() => setRemoveHovered(false)}
                onClick={() => {
                  setModerating('remove');
                  sendToDevvit({ type: 'MODERATE', action: 'remove', postId: item.postId });
                }}
              >
                {moderating === 'remove' ? 'Removing...' : 'Remove'}
              </button>
            </>
          )}
          <button
            disabled={!!moderating}
            style={{
              fontFamily: "'Geist', sans-serif",
              fontWeight: 500,
              fontSize: '11px',
              borderRadius: '6px',
              border: `1px solid ${t.border}`,
              cursor: moderating ? 'default' : 'pointer',
              padding: '5px 10px',
              color: t.textSecondary,
              backgroundColor: openHovered && !moderating ? t.bgCardHover : 'transparent',
              opacity: moderating ? 0.6 : 1,
              transition: 'background-color 0.1s',
            }}
            onMouseEnter={() => setOpenHovered(true)}
            onMouseLeave={() => setOpenHovered(false)}
            onClick={() => sendToDevvit({ type: 'NAVIGATE', url: item.permalink })}
          >
            Open Post
          </button>
        </div>
      </div>
    </div>
  );
}
