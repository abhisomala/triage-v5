import { useEffect, useState } from 'preact/hooks';
import { ScoredQueueItem, sendToDevvit, onDevvitMessage } from './utils/messages';
import { ThemeContext, DARK, LIGHT, useTheme } from './utils/theme';
import { StatsBar } from './components/StatsBar';
import { QueueColumn } from './components/QueueColumn';
import { EmptyState } from './components/EmptyState';
import { CrisisBanner } from './components/CrisisBanner';

type AppState = 'loading' | 'loaded' | 'error';

const CRISIS_KEYWORDS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'selfharm',
];

function hasCrisisContent(item: ScoredQueueItem): boolean {
  const allReasons = [
    ...item.userReportReasons,
    ...item.modReportReasons,
    item.topReason,
  ].map((r) => r.toLowerCase());
  return CRISIS_KEYWORDS.some((kw) => allReasons.some((r) => r.includes(kw)));
}

function AppInner() {
  const { t } = useTheme();
  const [state, setState] = useState<AppState>('loading');
  const [items, setItems] = useState<ScoredQueueItem[]>([]);
  const [cachedAt, setCachedAt] = useState<number>(Date.now());
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== 'undefined' && window.innerWidth < 640
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const cleanup = onDevvitMessage((msg) => {
      if (msg.type === 'QUEUE_DATA') {
        setItems(msg.items);
        setCachedAt(msg.cachedAt);
        setState('loaded');
      } else if (msg.type === 'LOADING') {
        setState('loading');
      } else if (msg.type === 'ERROR') {
        setErrorMessage(msg.message);
        setState('error');
      }
    });
    sendToDevvit({ type: 'READY' });
    return cleanup;
  }, []);

  const handleRefresh = () => {
    setState('loading');
    sendToDevvit({ type: 'REFRESH' });
  };

  const urgentItems = items.filter((i) => i.tier === 'urgent');
  const otherItems  = items.filter((i) => i.tier !== 'urgent');
  const crisisItems = items.filter(hasCrisisContent);

  if (state === 'loading') return <EmptyState type="loading" />;
  if (state === 'error')   return <EmptyState type="error" message={errorMessage} onRetry={handleRefresh} />;
  if (items.length === 0)  return <EmptyState type="empty" onRefresh={handleRefresh} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh',
                  backgroundColor: t.bgMain, color: t.textPrimary,
                  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                  overflow: 'hidden' }}>
      <StatsBar
        urgentCount={urgentItems.length}
        totalCount={items.length}
        cachedAt={cachedAt}
        onRefresh={handleRefresh}
      />
      {crisisItems.length > 0 && <CrisisBanner count={crisisItems.length} />}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', gap: '1px',
                    backgroundColor: t.borderSubtle,
                    flexDirection: isMobile ? 'column' : 'row',
                    overflowY: isMobile ? 'auto' : 'hidden' }}>
        <QueueColumn
          label="Priority"
          labelColor="#ef4444"
          items={urgentItems}
          emptyMessage="No urgent items right now."
          isMobile={isMobile}
        />
        <QueueColumn
          label="Queue"
          labelColor="#6b7280"
          items={otherItems}
          emptyMessage="No other items in queue."
          isMobile={isMobile}
        />
      </div>
    </div>
  );
}

export function App() {
  const [isDark, setIsDark] = useState(true);
  const toggleTheme = () => setIsDark((d) => !d);
  const t = isDark ? DARK : LIGHT;

  return (
    <ThemeContext.Provider value={{ t, isDark, toggleTheme }}>
      <AppInner />
    </ThemeContext.Provider>
  );
}
