import type { ComponentChild } from 'preact';
import { useEffect } from 'preact/hooks';
import { ScoredQueueItem } from '../utils/messages';
import { useTheme } from '../utils/theme';
import { QueueCard } from './QueueCard';

interface QueueColumnProps {
  label: string;
  items: ScoredQueueItem[];
  emptyMessage: string;
  isMobile?: boolean;
  compact?: boolean;
  isPriority?: boolean;
  onModerated: (postId: string) => void;
  headerAction?: ComponentChild;
  urgentFlash?: boolean;
  selectionMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelected?: (postId: string) => void;
}

export function QueueColumn({
  label,
  items,
  emptyMessage,
  isMobile,
  compact,
  isPriority,
  onModerated,
  headerAction,
  urgentFlash,
  selectionMode,
  selectedIds,
  onToggleSelected,
}: QueueColumnProps) {
  const { t } = useTheme();

  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes card-enter {
        from { opacity: 0; transform: translateY(8px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      @keyframes urgent-flash {
        0%, 100% { border-color: transparent; }
        25%, 75% { border-color: #ff6b6b; }
      }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  const labelColor   = isPriority ? t.urgentBadge : t.textSecondary;
  const headerBorder = isPriority
    ? `3px solid ${t.urgentBadge}`
    : `1px solid ${t.border}`;

  return (
    <div style={{
      flex: isMobile ? 'none' : 1,
      display: 'flex',
      flexDirection: 'column' as const,
      backgroundColor: t.bgMain,
      overflow: isMobile ? 'visible' : 'hidden',
      border: '2px solid transparent',
      borderRadius: '4px',
      animation: urgentFlash ? 'urgent-flash 2s ease' : 'none',
    }}>
      {/* Column header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: compact ? '12px' : '12px 16px', borderBottom: headerBorder, flexShrink: 0,
                    gap: '10px', flexWrap: 'wrap' as const }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            fontFamily: "'Geist', sans-serif",
            fontWeight: isPriority ? 700 : 600,
            fontSize: isPriority ? '14px' : '13px',
            textTransform: 'uppercase' as const,
            letterSpacing: '0.1em',
            color: labelColor,
          }}>
            {label}
          </span>
          <span style={{
            fontFamily: "'Geist Mono', monospace",
            fontWeight: 600,
            fontSize: '12px',
            backgroundColor: t.border,
            color: t.textSecondary,
            borderRadius: '20px',
            padding: '2px 8px',
          }}>
            {items.length}
          </span>
        </div>
        {headerAction}
      </div>

      {/* Card list */}
      <div style={{
        flex: isMobile ? 'none' : 1,
        overflowY: isMobile ? 'visible' : 'auto' as const,
        padding: '12px',
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '8px',
        transition: 'all 0.3s ease',
      }}>
        {items.length === 0 ? (
          <p style={{ fontFamily: "'Geist', sans-serif", color: t.textMuted, fontSize: '13px',
                      textAlign: 'center' as const, marginTop: '32px' }}>
            {emptyMessage}
          </p>
        ) : (
          items.map((item, index) => (
            <QueueCard
              key={item.postId}
              item={item}
              entranceIndex={index}
              onModerated={onModerated}
              compact={compact}
              selectionMode={selectionMode}
              selected={selectedIds?.has(item.postId) ?? false}
              onToggleSelected={onToggleSelected}
            />
          ))
        )}
      </div>
    </div>
  );
}
