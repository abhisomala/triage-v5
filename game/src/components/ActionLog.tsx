import { useState, useEffect } from 'preact/hooks';
import { useTheme } from '../utils/theme';
import { ActionRecord, fetchActions, undoAction } from '../utils/messages';

export function ActionLog() {
  const { t } = useTheme();
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [undoing, setUndoing] = useState<number | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);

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

  return (
    <div style={{
      width: '280px',
      flexShrink: 0,
      backgroundColor: t.bgCard,
      borderLeft: `1px solid ${t.border}`,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '12px 16px',
        borderBottom: `1px solid ${t.border}`,
        fontFamily: "'Geist Mono', monospace",
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase' as const,
        color: t.textSecondary,
      }}>
        Action History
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
        {actions.map((record) => (
          <div key={record.timestamp} style={{
            padding: '10px 12px',
            marginBottom: '6px',
            backgroundColor: t.bgMain,
            borderRadius: '8px',
            border: `1px solid ${t.border}`,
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

            {canUndo(record.timestamp) && (
              <button
                onClick={() => handleUndo(record)}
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
        ))}
      </div>
    {undoError && (
        <div style={{ padding: '8px 12px', color: '#ef4444', fontSize: '11px', fontFamily: "'Geist Mono', monospace" }}>
          {undoError}
        </div>
      )}
    </div>
  );
}