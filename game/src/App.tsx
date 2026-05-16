import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ScoredQueueItem,
  bulkModeratePosts,
  clearTestData,
  fetchQueue,
  loadTestData,
  refreshQueue,
  scanRecentPosts,
  sendTestDigest,
} from './utils/messages';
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

function formatAgeLabel(timestamp: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / 1440)}d`;
}

interface QueueOverviewProps {
  urgentCount: number;
  reviewCount: number;
  routineCount: number;
  crisisCount: number;
  totalCount: number;
  oldestUrgentAt?: number;
  compact?: boolean;
  selectionMode: boolean;
  selectedCount: number;
  bulkBusy: boolean;
  onToggleSelectionMode: () => void;
  onBulkRemove: () => void;
}

function QueueOverview({
  urgentCount,
  reviewCount,
  routineCount,
  crisisCount,
  totalCount,
  oldestUrgentAt,
  compact,
  selectionMode,
  selectedCount,
  bulkBusy,
  onToggleSelectionMode,
  onBulkRemove,
}: QueueOverviewProps) {
  const { t } = useTheme();
  const urgentPct = totalCount > 0 ? Math.max(urgentCount / totalCount, 0.03) : 0;
  const reviewPct = totalCount > 0 ? Math.max(reviewCount / totalCount, 0.03) : 0;
  const routinePct = totalCount > 0 ? Math.max(routineCount / totalCount, 0.03) : 0;

  const metrics = [
    { label: 'Urgent', value: urgentCount, color: t.urgentBadge },
    { label: 'Review', value: reviewCount, color: t.reviewBadge },
    { label: 'Routine', value: routineCount, color: t.routineBadge },
    { label: 'Oldest urgent', value: oldestUrgentAt ? formatAgeLabel(oldestUrgentAt) : '-', color: t.textSecondary },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: compact ? '1fr' : 'minmax(280px, 360px) 1fr',
      gap: compact ? '10px' : '14px',
      padding: compact ? '10px' : '12px 14px',
      backgroundColor: t.bgMain,
      borderBottom: `1px solid ${t.border}`,
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '8px', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'baseline' }}>
          <span style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.12em',
            textTransform: 'uppercase' as const,
            color: t.textSecondary,
          }}>
            Live workload
          </span>
          <span style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: '11px',
            color: crisisCount > 0 ? t.urgentBadge : t.textMuted,
            whiteSpace: 'nowrap' as const,
          }}>
            {crisisCount > 0 ? `${crisisCount} crisis` : 'no crisis flags'}
          </span>
        </div>
        <div style={{ display: 'flex', height: '10px', borderRadius: '999px', overflow: 'hidden', backgroundColor: t.border }}>
          <div style={{ width: `${urgentPct * 100}%`, backgroundColor: t.urgentBadge }} />
          <div style={{ width: `${reviewPct * 100}%`, backgroundColor: t.reviewBadge }} />
          <div style={{ width: `${routinePct * 100}%`, backgroundColor: t.routineBadge }} />
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
        gap: '8px',
      }}>
        {metrics.map((metric) => (
          <div key={metric.label} style={{
            border: `1px solid ${t.border}`,
            borderRadius: '8px',
            backgroundColor: t.bgCard,
            padding: compact ? '6px 10px' : '8px 12px',
            minWidth: 0,
          }}>
            <div style={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: '10px',
              letterSpacing: '0.1em',
              textTransform: 'uppercase' as const,
              color: t.textMuted,
              marginBottom: '4px',
            }}>
              {metric.label}
            </div>
            <div style={{ color: metric.color, fontSize: '16px', fontWeight: 700, lineHeight: 1 }}>
              {metric.value}
            </div>
          </div>
        ))}
      </div>
      <div style={{
        gridColumn: compact ? undefined : '1 / -1',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '10px',
        flexWrap: 'wrap' as const,
        borderTop: `1px solid ${t.border}`,
        paddingTop: '10px',
      }}>
        <span style={{
          fontFamily: "'Geist Mono', monospace",
          fontSize: '11px',
          color: selectionMode ? t.accent : t.textMuted,
          letterSpacing: '0.06em',
          textTransform: 'uppercase' as const,
        }}>
          {selectionMode ? `${selectedCount} selected` : 'bulk tools'}
        </span>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
          <button
            onClick={onToggleSelectionMode}
            style={{
              border: `1px solid ${selectionMode ? t.accent : t.border}`,
              borderRadius: '6px',
              backgroundColor: selectionMode ? t.bgElevated : t.bgCard,
              color: selectionMode ? t.textPrimary : t.textSecondary,
              cursor: 'pointer',
              padding: '7px 12px',
              fontSize: '12px',
              fontFamily: "'Geist', sans-serif",
              fontWeight: 600,
            }}
          >
            {selectionMode ? 'Done Selecting' : 'Select Posts'}
          </button>
          <button
            onClick={onBulkRemove}
            disabled={!selectionMode || selectedCount === 0 || bulkBusy}
            style={{
              border: 'none',
              borderRadius: '6px',
              backgroundColor: '#b91c1c',
              color: '#ffffff',
              cursor: !selectionMode || selectedCount === 0 || bulkBusy ? 'not-allowed' : 'pointer',
              opacity: !selectionMode || selectedCount === 0 || bulkBusy ? 0.55 : 1,
              padding: '7px 12px',
              fontSize: '12px',
              fontFamily: "'Geist', sans-serif",
              fontWeight: 700,
            }}
          >
            {bulkBusy ? 'Removing...' : 'Remove Selected'}
          </button>
        </div>
      </div>
    </div>
  );
}

function AppInner() {
  const { t } = useTheme();
  const [state, setState] = useState<AppState>('loading');
  const [items, setItems] = useState<ScoredQueueItem[]>([]);
  const [cachedAt, setCachedAt] = useState<number>(Date.now());
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [viewportWidth, setViewportWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [prioritySort, setPrioritySort] = useState<'severity' | 'oldest'>('severity');
  const [queueFilter, setQueueFilter] = useState<'all' | 'review' | 'routine'>('all');
  const [wasEverPopulated, setWasEverPopulated] = useState(false);
  const [capped, setCapped] = useState(false);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(60);
  const [urgentFlash, setUrgentFlash] = useState(false);
  const [actionHistoryCollapsed, setActionHistoryCollapsed] = useState(true);
  const [activeMobileTab, setActiveMobileTab] = useState<'priority' | 'queue' | 'history'>('priority');
  const [demoBusy, setDemoBusy] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
const prevUrgentIds = useRef<Set<string>>(new Set());
  const loadRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    // Request fullscreen on initial load
    import('@devvit/web/client').then(({ requestExpandedMode }) => {
      void Promise.resolve(requestExpandedMode(new MouseEvent('click'), 'default')).catch(() => {});
    });
  }, []);

  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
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
        const data = await refreshQueue();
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
    const load = async () => {
      setState('loading');
      try {
        const data = await refreshQueue();
        const deduped = data.items.filter(
          (item, index, self) => index === self.findIndex((i) => i.postId === item.postId)
        );
        setItems(deduped);
        setCachedAt(data.cachedAt);
        setCapped(data.capped ?? false);
        setState('loaded');
      } catch {
        setErrorMessage('Failed to refresh queue. Please try again.');
        setState('error');
      }
    };
    void load();
  };

  const handleLoadTestData = async () => {
    setDemoBusy(true);
    try {
      await loadTestData();
      setSecondsUntilRefresh(60);
      const data = await fetchQueue();
      const deduped = data.items.filter(
        (item, index, self) => index === self.findIndex((i) => i.postId === item.postId)
      );
      setItems(deduped);
      setCachedAt(data.cachedAt);
      setCapped(data.capped ?? false);
      setState('loaded');
      setActiveMobileTab('priority');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleScanRecentPosts = async () => {
    setScanBusy(true);
    try {
      const data = await scanRecentPosts();
      const deduped = data.items.filter(
        (item, index, self) => index === self.findIndex((i) => i.postId === item.postId)
      );
      setItems(deduped);
      setCachedAt(data.cachedAt);
      setCapped(data.capped ?? false);
      setSecondsUntilRefresh(60);
      setState('loaded');
      setActiveMobileTab('priority');
    } finally {
      setScanBusy(false);
    }
  };

  const handleClearTestData = async () => {
    setDemoBusy(true);
    try {
      await clearTestData();
      setItems([]);
      setSelectedIds(new Set());
      setSelectionMode(false);
      setCachedAt(Date.now());
      setCapped(false);
      setSecondsUntilRefresh(60);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleModerated = (postId: string) => {
    setItems((prev) => prev.filter((i) => i.postId !== postId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(postId);
      return next;
    });
  };

  const handleSendTestDigest = async () => {
    setDigestBusy(true);
    try {
      await sendTestDigest();
    } finally {
      setDigestBusy(false);
    }
  };

  const handleToggleSelectionMode = () => {
    setSelectionMode((enabled) => {
      if (enabled) setSelectedIds(new Set());
      return !enabled;
    });
  };

  const handleToggleSelected = (postId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const handleBulkRemove = async () => {
    const postIds = [...selectedIds];
    if (postIds.length === 0) return;

    setBulkBusy(true);
    try {
      await bulkModeratePosts(postIds, 'remove');
      setItems((prev) => prev.filter((item) => !selectedIds.has(item.postId)));
      setSelectedIds(new Set());
      setSelectionMode(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const urgentItems = items.filter((i) => i.tier === 'urgent');
  const reviewItems = items.filter((i) => i.tier === 'review');
  const routineItems = items.filter((i) => i.tier === 'routine');
  const otherItems = items.filter((i) => i.tier !== 'urgent');
  const crisisItems = items.filter(hasCrisisContent);
  const isMobile = viewportWidth < 760;
  const isCompact = viewportWidth < 860;
  const compactCards = viewportWidth < 1180;
  const oldestUrgentAt = urgentItems.length > 0
    ? Math.min(...urgentItems.map((item) => item.createdAt))
    : undefined;

  const sortedUrgentItems = prioritySort === 'oldest'
    ? [...urgentItems].sort((a, b) => a.createdAt - b.createdAt)
    : urgentItems;
  const visibleQueueItems = queueFilter === 'review'
    ? reviewItems
    : queueFilter === 'routine'
    ? routineItems
    : otherItems;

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

  const queueFilterToggle = (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: '2px',
      border: `1px solid ${t.border}`,
      borderRadius: '6px',
      overflow: 'hidden',
      minWidth: isCompact ? '100%' : '210px',
    }}>
      {([
        ['all', 'All'],
        ['review', 'Review'],
        ['routine', 'Routine'],
      ] as const).map(([value, label]) => (
        <button
          key={value}
          onClick={() => setQueueFilter(value)}
          style={{
            border: 'none',
            padding: '5px 8px',
            fontSize: '10px',
            fontFamily: "'Geist Mono', monospace",
            textTransform: 'uppercase' as const,
            letterSpacing: '0.06em',
            color: queueFilter === value ? t.textPrimary : t.textMuted,
            backgroundColor: queueFilter === value ? t.bgElevated : 'transparent',
            cursor: 'pointer',
            minWidth: 0,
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
        onScanRecentPosts={handleScanRecentPosts}
        onClearTestData={handleClearTestData}
        onSendTestDigest={handleSendTestDigest}
        isBusy={demoBusy || scanBusy || digestBusy}
        compact={isCompact}
      />
      {crisisItems.length > 0 && <CrisisBanner count={crisisItems.length} />}
      <QueueOverview
        urgentCount={urgentItems.length}
        reviewCount={reviewItems.length}
        routineCount={routineItems.length}
        crisisCount={crisisItems.length}
        totalCount={items.length}
        oldestUrgentAt={oldestUrgentAt}
        compact={isCompact}
        selectionMode={selectionMode}
        selectedCount={selectedIds.size}
        bulkBusy={bulkBusy}
        onToggleSelectionMode={handleToggleSelectionMode}
        onBulkRemove={handleBulkRemove}
      />
      {isMobile && mobileTabs}
      <div style={{
        display: 'flex', flex: 1, overflow: 'hidden', gap: '1px',
        backgroundColor: t.border,
        flexDirection: isMobile ? 'column' : 'row',
        overflowY: isMobile ? 'auto' : 'hidden',
      }}>
        {items.length === 0 ? (
          <div style={{ flex: 1, backgroundColor: t.bgMain, overflow: 'hidden' as const }}>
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
                compact={compactCards}
                isPriority={true}
                onModerated={handleModerated}
                headerAction={sortToggle}
                urgentFlash={urgentFlash}
                selectionMode={selectionMode}
                selectedIds={selectedIds}
                onToggleSelected={handleToggleSelected}
              />
            )}
            {(!isMobile || activeMobileTab === 'queue') && (
              <QueueColumn
                label="Queue"
                items={visibleQueueItems}
                emptyMessage="No other items in queue."
                isMobile={isMobile}
                compact={compactCards}
                onModerated={handleModerated}
                headerAction={queueFilterToggle}
                selectionMode={selectionMode}
                selectedIds={selectedIds}
                onToggleSelected={handleToggleSelected}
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
  const readExternalTheme = () => {
    if (typeof window === 'undefined') return true;

    const themeMarkers = [
      document.documentElement.dataset.theme,
      document.body?.dataset.theme,
      document.documentElement.className,
      document.body?.className,
      document.documentElement.style.colorScheme,
      document.body?.style.colorScheme,
    ].join(' ').toLowerCase();

    if (themeMarkers.includes('light')) return false;
    if (themeMarkers.includes('dark')) return true;

    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  };

  const [isDark, setIsDark] = useState(readExternalTheme);
  const toggleTheme = () => setIsDark((d) => !d);
  const t = isDark ? DARK : LIGHT;

  useEffect(() => {
    const syncTheme = () => setIsDark(readExternalTheme());
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', syncTheme);

    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    });
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'style'],
      });
    }

    syncTheme();

    return () => {
      media?.removeEventListener?.('change', syncTheme);
      observer.disconnect();
    };
  }, []);

  return (
    <ThemeContext.Provider value={{ t, isDark, toggleTheme }}>
      <AppInner />
    </ThemeContext.Provider>
  );
}
