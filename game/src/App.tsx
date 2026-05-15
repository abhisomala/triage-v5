import { useEffect, useRef, useState } from 'preact/hooks';
import { ScoredQueueItem, clearTestData, fetchQueue, loadTestData } from './utils/messages';
import { ThemeContext, DARK, LIGHT, useTheme } from './utils/theme';
import { StatsBar } from './components/StatsBar';
import { QueueColumn } from './components/QueueColumn';
import { EmptyState } from './components/EmptyState';
import { CrisisBanner } from './components/CrisisBanner';
import { ActionLog } from './components/ActionLog';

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
  const [prioritySort, setPrioritySort] = useState<'severity' | 'oldest'>('severity');
  const [wasEverPopulated, setWasEverPopulated] = useState(false);
  const [capped, setCapped] = useState(false);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(60);
  const [urgentFlash, setUrgentFlash] = useState(false);
  const [actionHistoryCollapsed, setActionHistoryCollapsed] = useState(true);
  const [activeMobileTab, setActiveMobileTab] = useState<'priority' | 'queue' | 'history'>('priority');
  const [demoBusy, setDemoBusy] = useState(false);
  const prevUrgentIds = useRef<Set<string>>(new Set());
  const loadRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (items.length > 0) setWasEverPopulated(true);
  }, [items.length]);

  useEffect(() => {
    const load = async () => {
      setState('loading');
      try {
        const data = await fetchQueue();
        const deduped = data.items.filter(
          (item, index, self) => index === self.findIndex((i) => i.postId === item.postId)
        );
        setItems(deduped);
        setCachedAt(data.cachedAt);
        setCapped(data.capped ?? false);
        setState('loaded');

        const newUrgentIds = new Set(deduped.filter((i) => i.tier === 'urgent').map((i) => i.postId));
        const hasNewUrgent = [...newUrgentIds].some((id) => !prevUrgentIds.current.has(id));
        prevUrgentIds.current = newUrgentIds;
        if (hasNewUrgent && prevUrgentIds.current.size > 0) {
          setUrgentFlash(true);
          setTimeout(() => setUrgentFlash(false), 2000);
        }
      } catch {
        setErrorMessage('Failed to load queue. Please try again.');
        setState('error');
      }
    };

    loadRef.current = load;
    load();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsUntilRefresh((s) => {
        if (s <= 1) {
          loadRef.current();
          return 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = () => {
    setSecondsUntilRefresh(60);
    loadRef.current();
  };

  const handleLoadTestData = async () => {
    setDemoBusy(true);
    try {
      await loadTestData();
      setSecondsUntilRefresh(60);
      await loadRef.current();
      setActiveMobileTab('priority');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearTestData = async () => {
    setDemoBusy(true);
    try {
      await clearTestData();
      setItems([]);
      setCachedAt(Date.now());
      setCapped(false);
      setSecondsUntilRefresh(60);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleModerated = (postId: string) => {
    setItems((prev) => prev.filter((i) => i.postId !== postId));
  };

  const urgentItems = items.filter((i) => i.tier === 'urgent');
  const otherItems = items.filter((i) => i.tier !== 'urgent');
  const crisisItems = items.filter(hasCrisisContent);

  const sortedUrgentItems = prioritySort === 'oldest'
    ? [...urgentItems].sort((a, b) => a.createdAt - b.createdAt)
    : urgentItems;

  if (state === 'loading') return <EmptyState type="loading" />;
  if (state === 'error') return <EmptyState type="error" message={errorMessage} onRetry={handleRefresh} />;

  const sortToggle = (
    <button
      onClick={() => setPrioritySort((s) => s === 'severity' ? 'oldest' : 'severity')}
      style={{
        backgroundColor: 'transparent',
        border: `1px solid ${t.border}`,
        borderRadius: '6px',
        padding: '3px 8px',
        fontSize: '11px',
        fontFamily: "'Geist Mono', monospace",
        color: t.textSecondary,
        cursor: 'pointer',
        letterSpacing: '0.05em',
      }}
    >
      {prioritySort === 'severity' ? 'BY SEVERITY' : 'BY AGE'}
    </button>
  );

  const mobileTabs = (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 1fr 1fr',
      gap: '1px',
      backgroundColor: t.border,
      borderBottom: `1px solid ${t.border}`,
      flexShrink: 0,
    }}>
      {([
        ['priority', `Priority ${urgentItems.length}`],
        ['queue', `Queue ${otherItems.length}`],
        ['history', 'History'],
      ] as const).map(([tab, label]) => (
        <button
          key={tab}
          onClick={() => setActiveMobileTab(tab)}
          style={{
            padding: '10px 6px',
            border: 'none',
            backgroundColor: activeMobileTab === tab ? t.bgElevated : t.bgCard,
            color: activeMobileTab === tab ? t.textPrimary : t.textSecondary,
            cursor: 'pointer',
            fontFamily: "'Geist Mono', monospace",
            fontSize: '11px',
            fontWeight: 600,
            textTransform: 'uppercase' as const,
            letterSpacing: '0.05em',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      backgroundColor: t.bgMain, color: t.textPrimary,
      fontFamily: "'Geist', ui-sans-serif, system-ui, sans-serif",
      overflow: 'hidden',
    }}>
      <StatsBar
        urgentCount={urgentItems.length}
        totalCount={items.length}
        cachedAt={cachedAt}
        onRefresh={handleRefresh}
        capped={capped}
        secondsUntilRefresh={secondsUntilRefresh}
        onLoadTestData={handleLoadTestData}
        onClearTestData={handleClearTestData}
        isBusy={demoBusy}
      />
      {crisisItems.length > 0 && <CrisisBanner count={crisisItems.length} />}
      {isMobile && mobileTabs}
      <div style={{
        display: 'flex', flex: 1, overflow: 'hidden', gap: '1px',
        backgroundColor: t.border,
        flexDirection: isMobile ? 'column' : 'row',
        overflowY: isMobile ? 'auto' : 'hidden',
      }}>
        {items.length === 0 ? (
          <div style={{ flex: 1, backgroundColor: t.bgMain, overflowY: 'auto' as const }}>
            <EmptyState type="empty" onRefresh={handleRefresh} allActioned={wasEverPopulated} />
          </div>
        ) : (
          <>
            {(!isMobile || activeMobileTab === 'priority') && (
              <QueueColumn
                label="Priority"
                items={sortedUrgentItems}
                emptyMessage="No urgent items right now."
                isMobile={isMobile}
                isPriority={true}
                onModerated={handleModerated}
                headerAction={sortToggle}
                urgentFlash={urgentFlash}
              />
            )}
            {(!isMobile || activeMobileTab === 'queue') && (
              <QueueColumn
                label="Queue"
                items={otherItems}
                emptyMessage="No other items in queue."
                isMobile={isMobile}
                onModerated={handleModerated}
              />
            )}
          </>
        )}
        {(!isMobile || activeMobileTab === 'history') && (
          <ActionLog
            isMobile={isMobile}
            collapsed={actionHistoryCollapsed}
            onToggleCollapsed={() => setActionHistoryCollapsed((v) => !v)}
          />
        )}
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
