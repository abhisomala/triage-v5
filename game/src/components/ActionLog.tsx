import { useState, useEffect } from 'preact/hooks';
import { useTheme } from '../utils/theme';
import { ActionRecord, fetchActions, undoAction } from '../utils/messages';

interface ActionLogProps {
  isMobile?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export function ActionLog({ isMobile, collapsed = false, onToggleCollapsed }: ActionLogProps) {
  const { t } = useTheme();
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [undoing, setUndoing] = useState<number | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [expandedAction, setExpandedAction] = useState<number | null>(null);

  const load = async () => {
    try {
      const data = await fetchActions();
      setActions(data);
    } catch {
      // silent fail
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
    }, []);

    const handleUndo = async (record: ActionRecord) => {
    setUndoing(record.timestamp);
    setUndoError(null);
    try {
        await undoAction(record.postId, record.action, record.timestamp);
        setActions((prev) => prev.filter((a) => a.timestamp !== record.timestamp));
    } catch (err) {
        setUndoError(String(err));
    } finally {
        setUndoing(null);
    }
    };

  const canUndo = (timestamp: number) => Date.now() - timestamp < 7200 * 1000;

  const formatTime = (timestamp: number) => {
    const mins = Math.floor((Date.now() - timestamp) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  };

  const formatFullTime = (timestamp: number) =>
    new Date(timestamp).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  if (collapsed && !isMobile) {
    return (
      <button
        onClick={onToggleCollapsed}
        style={{
          width: '48px',
          flexShrink: 0,
          backgroundColor: t.bgCard,
          border: 'none',
          borderLeft: `1px solid ${t.border}`,
          color: t.textSecondary,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          writingMode: 'vertical-rl' as const,
          textTransform: 'uppercase' as const,
          letterSpacing: '0.12em',
          fontFamily: "'Geist Mono', monospace",
          fontSize: '11px',
          fontWeight: 600,
        }}
        aria-label="Expand action history"
      >
        History {actions.length}
      </button>
    );
  }

  return (
    <div style={{
      width: isMobile ? '100%' : '320px',
      minHeight: isMobile ? '0' : undefined,
      flex: isMobile ? 1 : '0 0 320px',
      flexShrink: 0,
      backgroundColor: t.bgCard,
      borderLeft: isMobile ? 'none' : `1px solid ${t.border}`,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '10px 12px',
        borderBottom: `1px solid ${t.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
      }}>
        <span style={{
          fontFamily: "'Geist Mono', monospace",
          fontSize: '11px',
          fontWeight: 600,
          letterSpacing: '0.1em',
          textTransform: 'uppercase' as const,
          color: t.textSecondary,
        }}>
          Action History
        </span>
        {!isMobile && (
          <button
            onClick={onToggleCollapsed}
            style={{
              border: `1px solid ${t.border}`,
              borderRadius: '6px',
              backgroundColor: 'transparent',
              color: t.textMuted,
              cursor: 'pointer',
              fontSize: '12px',
              padding: '3px 7px',
            }}
            aria-label="Collapse action history"
          >
            Hide
          </button>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
        {loading && (
          <div style={{ padding: '16px', color: t.textMuted, fontSize: '12px', textAlign: 'center' as const }}>
            Loading...
          </div>
        )}
        {!loading && actions.length === 0 && (
          <div style={{ padding: '16px', color: t.textMuted, fontSize: '12px', textAlign: 'center' as const }}>
            No actions yet this session.
          </div>
        )}
        {actions.map((record) => {
          const expanded = expandedAction === record.timestamp;
          return (
          <div
            key={record.timestamp}
            onClick={() => setExpandedAction(expanded ? null : record.timestamp)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setExpandedAction(expanded ? null : record.timestamp);
              }
            }}
            role="button"
            tabIndex={0}
            style={{
            padding: '10px 12px',
            marginBottom: '6px',
            backgroundColor: t.bgMain,
            borderRadius: '8px',
            border: `1px solid ${t.border}`,
            width: '100%',
            textAlign: 'left' as const,
            cursor: 'pointer',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{
                fontSize: '10px',
                fontFamily: "'Geist Mono', monospace",
                fontWeight: 600,
                letterSpacing: '0.1em',
                textTransform: 'uppercase' as const,
                color: record.action === 'approve' ? '#2ea043' : '#ef4444',
                backgroundColor: record.action === 'approve' ? 'rgba(46,160,67,0.1)' : 'rgba(239,68,68,0.1)',
                padding: '2px 6px',
                borderRadius: '4px',
              }}>
                {record.action === 'approve' ? 'Approved' : 'Removed'}
              </span>
              <span style={{ fontSize: '10px', color: t.textMuted, fontFamily: "'Geist Mono', monospace" }}>
                {formatTime(record.timestamp)}
              </span>
            </div>

            <div style={{
              fontSize: '12px',
              color: t.textPrimary,
              fontFamily: "'Geist', sans-serif",
              fontWeight: 500,
              marginBottom: '8px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap' as const,
            }}>
              {record.title || record.postId}
            </div>

            {expanded && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: '72px 1fr',
                gap: '5px 8px',
                padding: '8px 0',
                borderTop: `1px solid ${t.border}`,
                borderBottom: canUndo(record.timestamp) ? `1px solid ${t.border}` : 'none',
                marginBottom: canUndo(record.timestamp) ? '8px' : 0,
                fontSize: '11px',
                fontFamily: "'Geist Mono', monospace",
                color: t.textSecondary,
              }}>
                <span style={{ color: t.textMuted }}>Post</span>
                <span style={{ overflowWrap: 'anywhere' as const }}>{record.postId}</span>
                <span style={{ color: t.textMuted }}>When</span>
                <span>{formatFullTime(record.timestamp)}</span>
                {record.author && (
                  <>
                    <span style={{ color: t.textMuted }}>Author</span>
                    <span>u/{record.author}</span>
                  </>
                )}
                {record.reason && (
                  <>
                    <span style={{ color: t.textMuted }}>Reason</span>
                    <span>{record.reason}</span>
                  </>
                )}
              </div>
            )}

            {canUndo(record.timestamp) && (
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  handleUndo(record);
                }}
                disabled={undoing === record.timestamp}
                style={{
                  width: '100%',
                  padding: '4px 8px',
                  fontSize: '11px',
                  fontFamily: "'Geist', sans-serif",
                  fontWeight: 600,
                  backgroundColor: 'transparent',
                  border: `1px solid ${t.border}`,
                  borderRadius: '6px',
                  color: t.textSecondary,
                  cursor: undoing === record.timestamp ? 'not-allowed' : 'pointer',
                  opacity: undoing === record.timestamp ? 0.5 : 1,
                }}
              >
                {undoing === record.timestamp ? 'Undoing...' : 'Undo'}
              </button>
            )}
          </div>
        )})}
      </div>
    {undoError && (
        <div style={{ padding: '8px 12px', color: '#ef4444', fontSize: '11px', fontFamily: "'Geist Mono', monospace" }}>
          {undoError}
        </div>
      )}
    </div>
  );
}
