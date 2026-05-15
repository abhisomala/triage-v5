import express from 'express';
import { createServer, getServerPort } from '@devvit/web/server';
import { reddit } from '@devvit/reddit';
import { redis } from '@devvit/redis';
import type { ScoredQueueItem } from '../types.js';
import { scoreQueueItem } from '../scorer.js';

const app = express();
app.use(express.json());

const router = express.Router();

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

router.get('/api/queue', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const cached = await redis.get(getRedisKey(subreddit.name));
    const meta = await redis.get(getMetaKey(subreddit.name));

    if (cached) {
      const items = JSON.parse(cached) as ScoredQueueItem[];
      res.json({ items, cachedAt: meta ? parseInt(meta) : Date.now(), capped: false });
      return;
    }

    res.json({ items: [], cachedAt: Date.now(), capped: false });
  } catch (err) {
    console.error('[triage] /api/queue error:', err);
    res.status(500).json({ error: 'Failed to load queue' });
  }
});

function makeTestQueue(subredditName: string): ScoredQueueItem[] {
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

  return rawItems
    .map((item) => scoreQueueItem(item))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.createdAt - a.createdAt));
}

router.post('/api/test-data/load', async (_req, res): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const items = makeTestQueue(subreddit.name);
    await redis.set(getRedisKey(subreddit.name), JSON.stringify(items));
    await redis.set(getMetaKey(subreddit.name), String(Date.now()));
    await redis.set(`triage:${subreddit.name}:capped`, '0');
    res.json({ success: true, count: items.length });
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
