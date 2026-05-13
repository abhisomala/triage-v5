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
  return `triage:${subredditName}:cachedAt`;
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

    const listing = await reddit.getModQueue({ subreddit: subreddit.name, type: 'post' });
    const items: ScoredQueueItem[] = [];
    for await (const post of listing) {
      const scored = scoreQueueItem({
        postId: post.id,
        title: post.title,
        permalink: post.permalink,
        author: post.authorName ?? '',
        subredditName: subreddit.name,
        userReportReasons: (post as any).userReportReasons ?? [],
        modReportReasons: (post as any).modReportReasons ?? [],
        createdAt: post.createdAt instanceof Date ? post.createdAt.getTime() : Number(post.createdAt),
      });
      if (scored) items.push(scored);
      if (items.length >= 500) break;
    }

    items.sort((a, b) => b.score - a.score);
    await redis.set(getRedisKey(subreddit.name), JSON.stringify(items));
    await redis.set(getMetaKey(subreddit.name), String(Date.now()));

    res.json({ items, cachedAt: Date.now(), capped: items.length >= 500 });
  } catch (err) {
    console.error('[triage] /api/queue error:', err);
    res.status(500).json({ error: 'Failed to load queue' });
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