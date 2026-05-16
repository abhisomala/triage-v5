import express from 'express';
import { createServer, getServerPort } from '@devvit/web/server';
import { reddit } from '@devvit/reddit';
import { redis } from '@devvit/redis';
import { settings } from '@devvit/settings';
import type { ScoredQueueItem } from '../types.js';
import { scoreQueueItem, sortScoredItems } from '../scorer.js';
import { REVIEW_KEYWORDS, ROUTINE_KEYWORDS, URGENT_KEYWORDS } from '../keywords.js';
import { applyGeminiShadowScoring, getGeminiApiKey } from '../aiScorer.js';
import { buildWeeklyDigestText, getSeenKey, type WeeklyDigestStats } from '../scheduler.js';

const app = express();
app.use(express.json());

const router = express.Router();

interface RawServerQueueItem {
  postId: string;
  title: string;
  permalink: string;
  author: string;
  subredditName: string;
  contentSnippet?: string;
  source: 'modqueue' | 'subreddit';
  userReportReasons: string[];
  modReportReasons: string[];
  createdAt: number;
}

function getRedisKey(subredditName: string): string {
  return `triage:${subredditName}:queue`;
}

function getMetaKey(subredditName: string): string {
  return `triage:${subredditName}:meta`;
}

function getActionKey(subredditName: string, timestamp: number): string {
  return `triage:${subredditName}:action:${timestamp}`;
}

function getActionIndexKey(subredditName: string): string {
  return `triage:${subredditName}:actionindex`;
}

function getWeeklyBaseKey(subredditName: string): string {
  return `triage:${subredditName}:weekly`;
}

function getSeenKey(subredditName: string, postId: string): string {
  return `triage:${subredditName}:seen:${postId}`;
}

async function enrichSeenState(
  subredditName: string,
  items: ScoredQueueItem[]
): Promise<ScoredQueueItem[]> {
  return Promise.all(
    items.map(async (item) => {
      try {
        const seenRaw = await redis.get(getSeenKey(subredditName, item.postId));
        if (seenRaw) return { ...item, lastSeenAt: parseInt(seenRaw, 10) };
      } catch {
        // Non-fatal; the card can still render as unreviewed.
      }
      return item;
    })
  );
}

function normalizeServerPost(post: any, subredditName: string): RawServerQueueItem | null {
  if (!post || !post.id) return null;

  const userReportReasons = Array.isArray(post.userReportReasons)
    ? post.userReportReasons.map(String).filter(Boolean)
    : Array.isArray(post.user_reports)
    ? post.user_reports.map((r: any) => String(Array.isArray(r) ? r[0] : r)).filter(Boolean)
    : [];

  const modReportReasons = Array.isArray(post.modReportReasons)
    ? post.modReportReasons.map(String).filter(Boolean)
    : Array.isArray(post.mod_reports)
    ? post.mod_reports.map((r: any) => String(Array.isArray(r) ? r[0] : r)).filter(Boolean)
    : [];

  if (userReportReasons.length === 0 && modReportReasons.length === 0) return null;

  const createdAt =
    post.createdAt instanceof Date
      ? post.createdAt.getTime()
      : typeof post.createdAt === 'number'
      ? post.createdAt * 1000
      : Date.now();

  return {
    postId: String(post.id),
    title: String(post.title ?? 'Untitled'),
    permalink: post.permalink
      ? `https://reddit.com${post.permalink}`
      : post.url ?? `https://reddit.com/r/${subredditName}`,
    author: String(post.authorName ?? post.author ?? 'unknown'),
    subredditName,
    contentSnippet: getContentSnippet(post),
    source: 'modqueue' as const,
    userReportReasons,
    modReportReasons,
    createdAt,
  };
}

function inferAttentionReasons(post: any): string[] {
  const text = [
    String(post.title ?? ''),
    String(post.body ?? ''),
    String(post.selftext ?? ''),
  ].join(' ').toLowerCase();
  const reasons: string[] = [];

  if (post.nsfw === true || post.over_18 === true) reasons.push('nsfw');

  for (const keyword of [...URGENT_KEYWORDS, ...REVIEW_KEYWORDS, ...ROUTINE_KEYWORDS]) {
    if (text.includes(keyword) && !reasons.includes(keyword)) {
      reasons.push(keyword);
    }
  }

  return reasons;
}

function normalizeScannedPost(post: any, subredditName: string): RawServerQueueItem | null {
  if (!post || !post.id) return null;
  if (post.removed === true || post.spam === true) return null;

  const userReportReasons = inferAttentionReasons(post);
  if (userReportReasons.length === 0) return null;

  const createdAt =
    post.createdAt instanceof Date
      ? post.createdAt.getTime()
      : typeof post.createdAt === 'number'
      ? post.createdAt * 1000
      : Date.now();

  return {
    postId: String(post.id),
    title: String(post.title ?? 'Untitled'),
    permalink: post.permalink
      ? `https://reddit.com${post.permalink}`
      : post.url ?? `https://reddit.com/r/${subredditName}`,
    author: String(post.authorName ?? post.author ?? 'unknown'),
    subredditName,
    contentSnippet: getContentSnippet(post),
    source: 'subreddit' as const,
    userReportReasons,
    modReportReasons: [],
    createdAt,
  };
}

function getContentSnippet(post: any): string | undefined {
  const body = String(post.body ?? post.selftext ?? '').trim();
  return body ? body.slice(0, 800) : undefined;
}

function mergeRawItems(items: Array<RawServerQueueItem | null>) {
  const byPostId = new Map<string, RawServerQueueItem>();

  for (const item of items) {
    if (!item) continue;
    const existing = byPostId.get(item.postId);
    if (!existing) {
      byPostId.set(item.postId, item);
      continue;
    }

    byPostId.set(item.postId, {
      ...existing,
      ...item,
      userReportReasons: [...new Set([...existing.userReportReasons, ...item.userReportReasons])],
      modReportReasons: [...new Set([...existing.modReportReasons, ...item.modReportReasons])],
      source: item.source === 'modqueue' || existing.source === 'modqueue' ? 'modqueue' : 'subreddit',
    });
  }

  return [...byPostId.values()];
}

function shouldShowQueueItem(item: ScoredQueueItem): boolean {
  if (item.source !== 'subreddit') return true;
  if (!hasRuleAttentionSignal(item)) return false;

  const score = item.aiThreatScore;
  if (typeof score === 'number') return score >= 50;

  return true;
}

function hasRuleAttentionSignal(item: ScoredQueueItem): boolean {
  const reasons = [...item.userReportReasons, ...item.modReportReasons]
    .map((reason) => reason.trim().toLowerCase())
    .filter(Boolean);
  return reasons.length > 0 && !reasons.every((reason) => reason === 'recent subreddit post');
}

async function refreshQueueFromServer(): Promise<{ items: ScoredQueueItem[]; capped: boolean }> {
  const subreddit = await reddit.getCurrentSubreddit();
  const subredditName = subreddit.name;
  const listing = (reddit as any).getModQueue({
    type: 'post',
    subreddit: subredditName,
    limit: 500,
  });

  const rawItems = [];
  for await (const post of listing) {
    const normalized = normalizeServerPost(post, subredditName);
    if (normalized) rawItems.push(normalized);
    if (rawItems.length >= 500) break;
  }

  const recentListing = reddit.getNewPosts({
    subredditName,
    limit: 100,
  });

  let scanned = 0;
  for await (const post of recentListing) {
    scanned += 1;
    rawItems.push(normalizeScannedPost(post, subredditName));
    if (scanned >= 100) break;
  }

  const mergedItems = mergeRawItems(rawItems);
  const scoredItems = mergedItems.map((item) => scoreQueueItem(item));
  const geminiApiKey = await getGeminiApiKey(settings);
  const shadowItems = await applyGeminiShadowScoring(scoredItems, geminiApiKey);
  const items = sortScoredItems(shadowItems.filter(shouldShowQueueItem));
  await redis.set(getRedisKey(subredditName), JSON.stringify(items));
  await redis.set(getMetaKey(subredditName), String(Date.now()));
  await redis.set(`triage:${subredditName}:capped`, rawItems.length >= 500 ? '1' : '0');

  return { items, capped: rawItems.length >= 500 };
}

async function scanRecentPostsFromServer(): Promise<{ items: ScoredQueueItem[]; scanned: number }> {
  const subreddit = await reddit.getCurrentSubreddit();
  const subredditName = subreddit.name;
  const listing = reddit.getNewPosts({
    subredditName,
    limit: 100,
  });

  const rawItems = [];
  let scanned = 0;
  for await (const post of listing) {
    scanned += 1;
    const normalized = normalizeScannedPost(post, subredditName);
    if (normalized) rawItems.push(normalized);
    if (scanned >= 100) break;
  }

  const scoredItems = rawItems.map((item) => scoreQueueItem(item));
  const geminiApiKey = await getGeminiApiKey(settings);
  const shadowItems = await applyGeminiShadowScoring(scoredItems, geminiApiKey);
  const items = sortScoredItems(shadowItems.filter(shouldShowQueueItem));

  await redis.set(getRedisKey(subredditName), JSON.stringify(items));
  await redis.set(getMetaKey(subredditName), String(Date.now()));
  await redis.set(`triage:${subredditName}:capped`, '0');

  return { items, scanned };
}

router.get('/api/queue', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const cached = await redis.get(getRedisKey(subreddit.name));
    const meta = await redis.get(getMetaKey(subreddit.name));
    const capped = await redis.get(`triage:${subreddit.name}:capped`);

    if (cached) {
<<<<<<< Updated upstream
      const items = JSON.parse(cached) as ScoredQueueItem[];
      // Enrich items with lastSeenAt from per-post seen keys
      const enriched = await Promise.all(
        items.map(async (item) => {
          const seenVal = await redis.get(getSeenKey(subreddit.name, item.postId));
          return seenVal ? { ...item, lastSeenAt: parseInt(seenVal) } : item;
        })
      );
=======
      const items = (JSON.parse(cached) as ScoredQueueItem[]).filter(shouldShowQueueItem);
      const enriched = await enrichSeenState(subreddit.name, items);
>>>>>>> Stashed changes
      res.json({ items: enriched, cachedAt: meta ? parseInt(meta) : Date.now(), capped: capped === '1' });
      return;
    }

    const fresh = await refreshQueueFromServer();
    const enriched = await enrichSeenState(subreddit.name, fresh.items);
    res.json({ items: enriched, cachedAt: Date.now(), capped: fresh.capped });
  } catch (err) {
    console.error('[triage] /api/queue error:', err);
    res.status(500).json({ error: 'Failed to load queue' });
  }
});

router.post('/api/queue/refresh', async (_req, res): Promise<void> => {
  try {
    const fresh = await refreshQueueFromServer();
    res.json({ items: fresh.items, cachedAt: Date.now(), capped: fresh.capped });
  } catch (err) {
    console.error('[triage] /api/queue/refresh error:', err);
    res.status(500).json({ error: 'Failed to refresh queue' });
  }
});

router.post('/api/test-data/scan-posts', async (_req, res): Promise<void> => {
  try {
    const result = await scanRecentPostsFromServer();
    res.json({ items: result.items, cachedAt: Date.now(), capped: false, scanned: result.scanned });
  } catch (err) {
    console.error('[triage] /api/test-data/scan-posts error:', err);
    res.status(500).json({ error: 'Failed to scan recent subreddit posts' });
  }
});

async function makeTestQueue(subredditName: string): Promise<ScoredQueueItem[]> {
  const now = Date.now();
  const rawItems = [
    {
      postId: 'test_urgent_crisis',
      title: 'User says they are suicidal in a late-night post',
      permalink: `https://reddit.com/r/${subredditName}/comments/test_urgent_crisis`,
      author: 'throwaway_help',
      subredditName,
      userReportReasons: ['self-harm or suicide'],
      modReportReasons: [],
      createdAt: now - 1000 * 60 * 142,
    },
    {
      postId: 'test_urgent_threat',
      title: 'Comment thread includes a direct threat toward another user',
      permalink: `https://reddit.com/r/${subredditName}/comments/test_urgent_threat`,
      author: 'heated_reply',
      subredditName,
      userReportReasons: ['threatening violence'],
      modReportReasons: ['threat'],
      createdAt: now - 1000 * 60 * 56,
    },
    {
      postId: 'test_review_nsfw',
      title: 'Borderline NSFW post needs a moderator decision',
      permalink: `https://reddit.com/r/${subredditName}/comments/test_review_nsfw`,
      author: 'maybe_allowed',
      subredditName,
      userReportReasons: ['nsfw violation'],
      modReportReasons: [],
      createdAt: now - 1000 * 60 * 30,
    },
    {
      postId: 'test_review_impersonation',
      title: 'Account may be impersonating a public figure',
      permalink: `https://reddit.com/r/${subredditName}/comments/test_review_impersonation`,
      author: 'real_official_99',
      subredditName,
      userReportReasons: ['impersonation'],
      modReportReasons: [],
      createdAt: now - 1000 * 60 * 18,
    },
    {
      postId: 'test_routine_spam',
      title: 'Low-effort promo link posted in the wrong thread',
      permalink: `https://reddit.com/r/${subredditName}/comments/test_routine_spam`,
      author: 'coupon_drop',
      subredditName,
      userReportReasons: ['spam'],
      modReportReasons: [],
      createdAt: now - 1000 * 60 * 9,
    },
  ];

  const scoredItems = rawItems
    .map((item) => scoreQueueItem(item))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.createdAt - a.createdAt));
  const geminiApiKey = await getGeminiApiKey(settings);
  return sortScoredItems(await applyGeminiShadowScoring(scoredItems, geminiApiKey));
}

async function handleSeedRequest(subredditName: string, res: any): Promise<void> {
  const items = await makeTestQueue(subredditName);
  await redis.set(getRedisKey(subredditName), JSON.stringify(items));
  await redis.set(getMetaKey(subredditName), String(Date.now()));
  await redis.set(`triage:${subredditName}:capped`, '0');
  res.json({ success: true, count: items.length });
}

router.post('/api/seed', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    await handleSeedRequest(subreddit.name, res);
  } catch (err) {
    console.error('[triage] /api/seed error:', err);
    res.status(500).json({ error: 'Failed to seed demo data' });
  }
});

router.post('/api/test-data/load', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    await handleSeedRequest(subreddit.name, res);
  } catch (err) {
    console.error('[triage] /api/test-data/load error:', err);
    res.status(500).json({ error: 'Failed to load test data' });
  }
});

router.post('/api/test-data/clear', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    await redis.del(getRedisKey(subreddit.name));
    await redis.del(getMetaKey(subreddit.name));
    await redis.del(`triage:${subreddit.name}:capped`);
    await redis.del(getActionIndexKey(subreddit.name));
    res.json({ success: true });
  } catch (err) {
    console.error('[triage] /api/test-data/clear error:', err);
    res.status(500).json({ error: 'Failed to clear test data' });
  }
});

router.post('/api/moderate', async (req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const { postId, action, title } = req.body as { postId: string; action: 'approve' | 'remove'; title?: string };
    const postFullId = `t3_${postId.replace('t3_', '')}`;

    if (action === 'approve') {
      await reddit.approve(postFullId as `t3_${string}`);
    } else {
      await reddit.remove(postFullId as `t3_${string}`, false);
    }

    // Log the action
    const timestamp = Date.now();
    const record = JSON.stringify({ postId, title: title ?? '', action, timestamp });
    const actionKey = getActionKey(subreddit.name, timestamp);
    const indexKey = getActionIndexKey(subreddit.name);

    await redis.set(actionKey, record, { expiration: new Date(timestamp + 7200 * 1000) });
    await redis.set(getSeenKey(subreddit.name, postId), String(timestamp), {
      expiration: new Date(timestamp + 7200 * 1000),
    });

    // Maintain an index of action timestamps (keep last 20)
    const existing = await redis.get(indexKey);
    const timestamps: number[] = existing ? JSON.parse(existing) : [];
    timestamps.unshift(timestamp);
    if (timestamps.length > 20) timestamps.splice(20);
    await redis.set(indexKey, JSON.stringify(timestamps));

    res.json({ success: true, postId, action });
  } catch (err) {
    console.error('[triage] /api/moderate error:', err);
    res.status(500).json({ error: 'Moderation action failed' });
  }
});

router.post('/api/moderate/bulk', async (req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const { postIds, action } = req.body as { postIds: string[]; action: 'approve' | 'remove' };
    const ids = Array.isArray(postIds) ? postIds.filter(Boolean) : [];

    if (ids.length === 0) {
      res.status(400).json({ error: 'No posts selected' });
      return;
    }

    const timestampBase = Date.now();
    const indexKey = getActionIndexKey(subreddit.name);
    const existing = await redis.get(indexKey);
    const timestamps: number[] = existing ? JSON.parse(existing) : [];

    for (let index = 0; index < ids.length; index += 1) {
      const postId = ids[index];
      const postFullId = `t3_${postId.replace('t3_', '')}`;
      if (action === 'approve') {
        await reddit.approve(postFullId as `t3_${string}`);
      } else {
        await reddit.remove(postFullId as `t3_${string}`, false);
      }

      const timestamp = timestampBase + index;
      const record = JSON.stringify({ postId, title: '', action, timestamp });
      await redis.set(getActionKey(subreddit.name, timestamp), record, {
        expiration: new Date(timestamp + 7200 * 1000),
      });
      await redis.set(getSeenKey(subreddit.name, postId), String(timestamp), {
        expiration: new Date(timestamp + 7200 * 1000),
      });
      timestamps.unshift(timestamp);
    }

    if (timestamps.length > 20) timestamps.splice(20);
    await redis.set(indexKey, JSON.stringify(timestamps));

    const cached = await redis.get(getRedisKey(subreddit.name));
    if (cached) {
      const selected = new Set(ids);
      const items = (JSON.parse(cached) as ScoredQueueItem[]).filter((item) => !selected.has(item.postId));
      await redis.set(getRedisKey(subreddit.name), JSON.stringify(items));
      await redis.set(getMetaKey(subreddit.name), String(Date.now()));
    }

    res.json({ success: true, count: ids.length, action });
  } catch (err) {
    console.error('[triage] /api/moderate/bulk error:', err);
    res.status(500).json({ error: 'Bulk moderation failed' });
  }
});
router.post('/api/test-digest', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const weeklyBase = getWeeklyBaseKey(subreddit.name);
    const [urgent, review, routine, total, crisis] = await Promise.all([
      redis.get(`${weeklyBase}:urgent`),
      redis.get(`${weeklyBase}:review`),
      redis.get(`${weeklyBase}:routine`),
      redis.get(`${weeklyBase}:total`),
      redis.get(`${weeklyBase}:crisis`),
    ]);

    let stats: WeeklyDigestStats = {
      urgent: parseInt(urgent ?? '0', 10),
      review: parseInt(review ?? '0', 10),
      routine: parseInt(routine ?? '0', 10),
      total: parseInt(total ?? '0', 10),
      crisis: parseInt(crisis ?? '0', 10),
    };

    if (stats.total === 0) {
      const cached = await redis.get(getRedisKey(subreddit.name));
      const items = cached ? JSON.parse(cached) as ScoredQueueItem[] : [];
      stats = {
        urgent: items.filter((item) => item.tier === 'urgent').length,
        review: items.filter((item) => item.tier === 'review').length,
        routine: items.filter((item) => item.tier === 'routine').length,
        total: items.length,
        crisis: items.filter((item) =>
          [...item.userReportReasons, ...item.modReportReasons, item.topReason]
            .join(' ')
            .toLowerCase()
            .match(/suicide|suicidal|self-harm|self harm|selfharm/)
        ).length,
      };
    }

    await reddit.sendPrivateMessage({
      to: `r/${subreddit.name}`,
      subject: `[Triage] Test weekly digest`,
      text: buildWeeklyDigestText(subreddit.name, stats),
    });

    res.json({ success: true, stats });
  } catch (err) {
    console.error('[triage] /api/test-digest error:', err);
    res.status(500).json({ error: 'Failed to send test digest' });
  }
});

router.get('/api/actions', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const indexKey = getActionIndexKey(subreddit.name);
    const existing = await redis.get(indexKey);
    if (!existing) { res.json({ actions: [] }); return; }

    const timestamps: number[] = JSON.parse(existing);
    const records = await Promise.all(
      timestamps.map(async (ts) => {
        const val = await redis.get(getActionKey(subreddit.name, ts));
        return val ? JSON.parse(val) : null;
      })
    );

    res.json({ actions: records.filter(Boolean) });
  } catch (err) {
    console.error('[triage] /api/actions error:', err);
    res.status(500).json({ error: 'Failed to load actions' });
  }
});

router.post('/api/undo', async (req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const { postId, originalAction, timestamp } = req.body as {
      postId: string;
      originalAction: 'approve' | 'remove';
      timestamp: number;
    };

    // Check TTL — only allow undo within 2 hours
    if (Date.now() - timestamp > 7200 * 1000) {
      res.status(400).json({ error: 'Undo window expired' });
      return;
    }

    const postFullId = `t3_${postId.replace('t3_', '')}`;

    // Reverse the original action
    if (originalAction === 'approve') {
      await reddit.remove(postFullId as `t3_${string}`, false);
    } else {
      await reddit.approve(postFullId as `t3_${string}`);
    }

    // Remove from action log
    await redis.del(getActionKey(subreddit.name, timestamp));
    const indexKey = getActionIndexKey(subreddit.name);
    const existing = await redis.get(indexKey);
    if (existing) {
      const timestamps: number[] = JSON.parse(existing);
      const updated = timestamps.filter((ts) => ts !== timestamp);
      await redis.set(indexKey, JSON.stringify(updated));
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[triage] /api/undo error:', err);
    res.status(500).json({ error: 'Undo failed' });
  }
});

app.use(router);

const port = getServerPort();
const server = createServer(app);
server.on('error', (err: Error) => console.error(`[triage] server error: ${err.stack}`));
server.listen(port, () => console.log(`[triage] server listening on port ${port}`));
