import { useState } from 'preact/hooks';
import { ScoredQueueItem, moderatePost, navigateToUrl } from '../utils/messages';
import { useTheme } from '../utils/theme';

interface QueueCardProps {
  item: ScoredQueueItem;
  onModerated: (postId: string) => void;
  entranceIndex?: number;
  compact?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelected?: (postId: string) => void;
}

const CRISIS_TERMS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'selfharm',
  'kill myself',
  'end my life',
  'better off dead',
  "wasn't alive",
  'wasnt alive',
  'not alive',
  'hate myself',
];

const VIOLENCE_TERMS = ['threat', 'threatening', 'violence', 'violent', 'murder', 'kill you', 'hurt you', 'shoot', 'stab', 'dox', 'doxxing'];
const REVIEW_TERMS = ['harassment', 'stalking', 'hate speech', 'minor', 'child', 'sexual', 'illegal', 'impersonation', 'misinformation', 'nsfw', 'off topic', 'off-topic'];
const ROUTINE_TERMS = ['spam', 'repost', 'wrong flair', 'duplicate', 'low effort'];

function inferVisibleThreatScore(item: ScoredQueueItem): number {
  if (typeof item.aiThreatScore === 'number') return item.aiThreatScore;
  if (typeof item.aiConfidence === 'number') return Math.round(item.aiConfidence * 100);

  const text = [
    item.title,
    item.contentSnippet ?? '',
    item.topReason,
    ...item.userReportReasons,
    ...item.modReportReasons,
  ].join(' ').toLowerCase();

  if (CRISIS_TERMS.some((term) => text.includes(term))) return 96;
  if (VIOLENCE_TERMS.some((term) => text.includes(term))) return 92;
  if (REVIEW_TERMS.some((term) => text.includes(term))) return item.tier === 'urgent' ? 90 : 70;
  if (ROUTINE_TERMS.some((term) => text.includes(term))) return 50;
  if (item.tier === 'urgent') return 90;
  if (item.tier === 'review') return 70;
  return 35;
}

export function QueueCard({
  item,
  onModerated,
  entranceIndex,
  compact,
  selectionMode,
  selected,
  onToggleSelected,
}: QueueCardProps) {
  const { t } = useTheme();
  const [approveHovered, setApproveHovered] = useState(false);
  const [removeHovered, setRemoveHovered]   = useState(false);
  const [openHovered, setOpenHovered]       = useState(false);
  const [titleHovered, setTitleHovered]     = useState(false);
  const [moderating, setModerating] = useState<'approve' | 'remove' | null>(null);
  const [moderated, setModerated]   = useState<'approve' | 'remove' | null>(null);
  const [fadeOut, setFadeOut] = useState(false);

  const handleModerate = async (action: 'approve' | 'remove') => {
    setModerating(action);
    try {
      await moderatePost(item.postId, action, item.title);
      setModerated(action);
      setModerating(null);
      setTimeout(() => {
        setFadeOut(true);
        setTimeout(() => {
          onModerated(item.postId);
        }, 300);
      }, 800);
    } catch {
      setModerating(null);
    }
  };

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
  const aiDisagreement = item.aiTier === 'urgent' && item.tier !== 'urgent' && typeof item.aiConfidence === 'number' && item.aiConfidence >= 0.75;
  const cardLeftBorder = item.tier === 'urgent' ? t.urgentBadge : item.tier === 'review' ? t.reviewBadge : t.border;
  const aiTierLabel = item.aiTier === 'urgent' ? 'Urgent' : item.aiTier === 'review' ? 'Review' : item.aiTier === 'routine' ? 'Routine' : '';
  const aiScore = inferVisibleThreatScore(item);
  const aiThreatLevel = item.aiThreatLevel ?? (
    aiScore >= 95 ? 'crisis'
      : aiScore >= 90 ? 'severe'
      : aiScore >= 70 ? 'review'
      : aiScore >= 50 ? 'routine'
      : 'normal'
  );
  const aiTierColor =
    aiThreatLevel === 'crisis' || aiThreatLevel === 'severe'
      ? t.urgentBadge
      : aiThreatLevel === 'review'
      ? t.reviewBadge
      : aiThreatLevel === 'routine'
      ? t.routineBadge
      : t.textMuted;
  const aiThreatLabel =
    aiThreatLevel === 'crisis' ? 'Crisis'
    : aiThreatLevel === 'severe' ? 'Severe'
    : aiThreatLevel === 'review' ? 'Needs review'
    : aiThreatLevel === 'routine' ? 'Routine'
    : aiTierLabel || 'Normal';

  return (
    <div style={{
      backgroundColor: t.bgCard,
      borderRadius: '10px',
      border: selected ? `1px solid ${t.accent}` : '1px solid transparent',
      borderLeft: selected
        ? `4px solid ${t.accent}`
        : aiDisagreement
        ? `4px dashed ${t.urgentBadge}`
        : `4px solid ${cardLeftBorder}`,
      padding: compact ? '14px' : '14px 16px',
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
          {selectionMode && (
            <button
              onClick={() => onToggleSelected?.(item.postId)}
              aria-label={selected ? 'Deselect post' : 'Select post'}
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                border: `1px solid ${selected ? t.accent : t.border}`,
                backgroundColor: selected ? t.accent : 'transparent',
                color: selected ? '#ffffff' : t.textSecondary,
                cursor: 'pointer',
                fontSize: '15px',
                fontWeight: 800,
                lineHeight: 1,
                marginRight: '8px',
                flexShrink: 0,
              }}
            >
              {selected ? '✓' : ''}
            </button>
          )}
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
        onClick={() => selectionMode ? onToggleSelected?.(item.postId) : navigateToUrl(item.permalink)}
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

      {(
        <div style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap' as const,
          gap: '4px',
          fontFamily: "'Geist', sans-serif",
          fontSize: '12px',
          minWidth: 0,
        }}>
          {/* AI tier label — uses same color as the tier badge */}
          <span style={{
            flexShrink: 0,
            fontFamily: "'Geist Mono', monospace",
            fontWeight: 700,
            fontSize: '11px',
            color: aiTierColor,
            textTransform: 'uppercase' as const,
            letterSpacing: '0.08em',
          }}>
            AI threat {aiScore}% {aiThreatLabel}
          </span>
          {/* Confidence percentage — bold, slightly larger */}
          {aiConfidenceLabel && (
            <span style={{
              flexShrink: 0,
              fontWeight: 700,
              fontSize: '12px',
              color: t.textSecondary,
            }}>
              {aiConfidenceLabel}
            </span>
          )}
          {/* "AI promoted" badge — only when the item was auto-promoted */}
          {item.aiPromoted && (
            <>
              <span style={{ color: t.textMuted, fontSize: '11px', flexShrink: 0 }}>·</span>
              <span style={{
                flexShrink: 0,
                fontSize: '11px',
                fontWeight: 600,
                color: t.accent,
              }}>
                AI promoted
              </span>
            </>
          )}
          {/* Separator dot + reason text */}
          {item.aiReason && (
            <>
              <span style={{ color: t.textMuted, fontSize: '11px', flexShrink: 0 }}>·</span>
              <span style={{
                fontSize: '12px',
                color: t.textSecondary,
                fontStyle: 'italic',
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap' as const,
              }}>
                {item.aiReason}
              </span>
            </>
          )}
        </div>
      )}

      {/*. Row 4 — footer */}
      <div style={{
        display: 'flex',
        alignItems: compact ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: '10px',
        flexDirection: compact ? 'column' as const : 'row' as const,
      }}>
        {/* Author + seen indicator */}
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '2px', minWidth: 0, flex: '1 1 auto' }}>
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
        <div style={{
          display: 'grid',
          alignItems: 'center',
          gap: '8px',
          gridTemplateColumns: compact ? '1fr 1fr 1fr' : 'auto auto auto',
          flex: compact ? '1 1 auto' : '0 0 auto',
          width: compact ? '100%' : undefined,
          minWidth: 0,
        }}>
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
                disabled={!!moderating || selectionMode}
                style={{
                  fontFamily: "'Geist', sans-serif",
                  fontWeight: 600,
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: moderating || selectionMode ? 'default' : 'pointer',
                  padding: compact ? '10px 14px' : '8px 22px',
                  backgroundColor: approveHovered && !moderating && !selectionMode ? 'rgba(46,160,67,0.75)' : 'rgba(26,127,55,0.55)',
                  color: '#ffffff',
                  
                  opacity: moderating || selectionMode ? 0.6 : 1,
                  transition: 'background-color 0.1s',
                  minWidth: 0,
                }}
                onMouseEnter={() => setApproveHovered(true)}
                onMouseLeave={() => setApproveHovered(false)}
                onClick={() => handleModerate('approve')}
              >
                {moderating === 'approve' ? 'Approving...' : 'Approve'}
              </button>
              <button
                disabled={!!moderating || selectionMode}
                style={{
                  fontFamily: "'Geist', sans-serif",
                  fontWeight: 600,
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: moderating || selectionMode ? 'default' : 'pointer',
                  padding: compact ? '10px 14px' : '8px 22px',
                  color: '#ffffff',
                  backgroundColor: removeHovered && !moderating && !selectionMode ? 'rgba(220,38,38,0.75)' : 'rgba(185,28,28,0.55)',
                  opacity: moderating || selectionMode ? 0.6 : 1,
                  transition: 'background-color 0.1s',
                  minWidth: 0,
                }}
                onMouseEnter={() => setRemoveHovered(true)}
                onMouseLeave={() => setRemoveHovered(false)}
                onClick={() => handleModerate('remove')}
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
              padding: compact ? '7px 6px' : '5px 10px',
              color: t.textSecondary,
              backgroundColor: openHovered && !moderating ? t.bgCardHover : 'transparent',
              opacity: moderating ? 0.6 : 1,
              transition: 'background-color 0.1s',
              minWidth: 0,
              whiteSpace: 'nowrap' as const,
            }}
            onMouseEnter={() => setOpenHovered(true)}
            onMouseLeave={() => setOpenHovered(false)}
            onClick={() => navigateToUrl(item.permalink)}
          >
            Open Post
          </button>
        </div>
      </div>
    </div>
  );
}
