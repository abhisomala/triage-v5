import { ScoredQueueItem } from '../utils/messages';
import { useTheme } from '../utils/theme';
import { QueueCard } from './QueueCard';

interface QueueColumnProps {
  label: string;
  labelColor: string;
  items: ScoredQueueItem[];
  emptyMessage: string;
  isMobile?: boolean;
}

export function QueueColumn({ label, labelColor, items, emptyMessage, isMobile }: QueueColumnProps) {
  const { t } = useTheme();

  return (
    <div style={{ flex: isMobile ? 'none' : 1, display: 'flex', flexDirection: 'column' as const,
                  backgroundColor: t.bgMain, overflow: isMobile ? 'visible' : 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', borderBottom: `2px solid ${labelColor}`, flexShrink: 0 }}>
        <span style={{ fontFamily: "'Geist Mono', monospace", fontWeight: 500, fontSize: '11px',
                       textTransform: 'uppercase' as const, letterSpacing: '0.16em', color: labelColor }}>
          {label}
        </span>
        <span style={{ fontFamily: "'Geist Mono', monospace", fontWeight: 500,
                       backgroundColor: t.bgElevated, color: t.textSecondary, fontSize: '11px',
                       borderRadius: '20px', padding: '2px 8px', border: `1px solid ${t.border}` }}>
          {items.length}
        </span>
      </div>
      <div style={{ flex: isMobile ? 'none' : 1, overflowY: isMobile ? 'visible' : 'auto' as const,
                    padding: '12px', display: 'flex', flexDirection: 'column' as const, gap: '6px' }}>
        {items.length === 0 ? (
          <p style={{ fontFamily: "'Geist', sans-serif", color: t.textMuted, fontSize: '13px',
                      textAlign: 'center' as const, marginTop: '32px' }}>
            {emptyMessage}
          </p>
        ) : (
          items.map((item) => <QueueCard key={item.postId} item={item} />)
        )}
      </div>
    </div>
  );
}
