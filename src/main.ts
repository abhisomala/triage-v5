import { Devvit, TriggerContext, useWebView, useState } from '@devvit/public-api';
import type { JSONValue } from '@devvit/public-api';
import { refreshQueue, getCachedQueue, getRedisKey, getMetaKey, getSeenKey, sendWeeklyDigest } from './scheduler.js';
import type { DevvitToWebMessage, WebToDevvitMessage } from './types.js';

Devvit.configure({
  redditAPI: true,
  redis: true,
});

// ─── App Settings ─────────────────────────────────────────────────────────────
Devvit.addSettings([
  {
    name: 'custom_urgent_keywords',
    label: 'Custom Urgent Keywords',
    helpText: 'Comma-separated words that trigger Urgent classification. Example: overdose,slur,raid',
    type: 'string',
    defaultValue: '',
  },
  {
    name: 'custom_review_keywords',
    label: 'Custom Review Keywords',
    helpText: 'Comma-separated words that trigger Review classification. Example: debate,controversial,nsfw',
    type: 'string',
    defaultValue: '',
  },
  {
    name: 'routine_as_urgent',
    label: 'Promote to Urgent',
    helpText: 'Comma-separated default-routine reasons to treat as Urgent. Example: spam,repost',
    type: 'string',
    defaultValue: '',
  },
  {
    name: 'urgent_as_routine',
    label: 'Demote to Routine',
    helpText: 'Comma-separated default-urgent reasons to treat as Routine. Example: self-harm,suicide',
    type: 'string',
    defaultValue: '',
  },
]);

// ─── Scheduler Job Definitions ────────────────────────────────────────────────
Devvit.addSchedulerJob({
  name: 'refresh_triage_queue',
  onRun: async (_event, context) => {
    await refreshQueue(context);
  },
});

Devvit.addSchedulerJob({
  name: 'weekly_digest',
  onRun: async (_event, context) => {
    await sendWeeklyDigest(context);
  },
});

// ─── App Install Trigger ──────────────────────────────────────────────────────
Devvit.addTrigger({
  event: 'AppInstall',
  onEvent: async (_event, context: TriggerContext) => {
    console.log('[triage] App installed — seeding cache and starting scheduler');
    await refreshQueue(context);
    await context.scheduler.runJob({
      name: 'refresh_triage_queue',
      cron: '*/5 * * * *',
    });
    await context.scheduler.runJob({
      name: 'weekly_digest',
      cron: '0 9 * * 1', // Every Monday at 9am UTC
    });
    console.log('[triage] Scheduler started');
  },
});

// ─── Mod Action Trigger ───────────────────────────────────────────────────────
Devvit.addTrigger({
  event: 'ModAction',
  onEvent: async (event, context: TriggerContext) => {
    const relevantActions = ['approvelink', 'removelink', 'spamlink'];
    if (!relevantActions.includes(event.action ?? '')) return;

    const targetId = event.targetPost?.id;
    if (!targetId) return;

    try {
      const subreddit = await context.reddit.getCurrentSubreddit();
      const cached = await getCachedQueue(context, subreddit.name);
      if (!cached) return;

      const updated = cached.items.filter((item) => item.postId !== targetId);
      if (updated.length !== cached.items.length) {
        await context.redis.set(
          getSeenKey(subreddit.name, targetId),
          String(Date.now()),
          { expiration: new Date(Date.now() + 7200 * 1000) }
        );
        await context.redis.set(getRedisKey(subreddit.name), JSON.stringify(updated));
        await context.redis.set(getMetaKey(subreddit.name), String(Date.now()));
        console.log(`[triage] ModAction: removed ${targetId} from cache`);
      }
    } catch (err) {
      console.error('[triage] ModAction trigger error:', err);
    }
  },
});

// ─── Custom Post Type (WebView host) ─────────────────────────────────────────
Devvit.addCustomPostType({
  name: 'Triage',
  description: 'Severity-sorted mod queue',
  height: 'tall',
  render: (context) => {
    const { reddit } = context;

    // Tracks whether the WebView should be open. Starts true so it opens immediately.
    // Reset to false via onUnmount so the platform can close it without a re-render
    // immediately re-triggering mount().
    const [webViewOpen, setWebViewOpen] = useState(true);

    const webView = useWebView<JSONValue, JSONValue>({
      url: 'index.html',
      onMessage: async (msg, hook) => {
        const message = msg as unknown as WebToDevvitMessage;

        if (message.type === 'NAVIGATE') {
          context.ui.navigateTo(message.url);
          return;
        }

        if (message.type === 'MODERATE') {
          try {
            const postFullId = `t3_${message.postId.replace('t3_', '')}`;
            if (message.action === 'approve') {
              await context.reddit.approve(postFullId);
            } else {
              await context.reddit.remove(postFullId, false);
            }
            hook.postMessage({
              type: 'MODERATE_SUCCESS',
              postId: message.postId,
              action: message.action,
            } as unknown as JSONValue);
          } catch (err) {
            console.error('[triage] MODERATE error:', err);
            hook.postMessage({
              type: 'MODERATE_ERROR',
              postId: message.postId,
              message: 'Action failed. Try again.',
            } as unknown as JSONValue);
          }
          return;
        }

        if (message.type !== 'READY' && message.type !== 'REFRESH') return;

        hook.postMessage({ type: 'LOADING' } as unknown as JSONValue);

        try {
          const subreddit = await reddit.getCurrentSubreddit();
          const cached = await getCachedQueue(context, subreddit.name);

          if (cached && cached.items.length > 0) {
            hook.postMessage({
              type: 'QUEUE_DATA',
              items: cached.items,
              cachedAt: cached.cachedAt,
              capped: cached.capped,
            } as unknown as JSONValue);
          } else {
            await refreshQueue(context);
            const fresh = await getCachedQueue(context, subreddit.name);
            hook.postMessage({
              type: 'QUEUE_DATA',
              items: fresh?.items ?? [],
              cachedAt: fresh?.cachedAt ?? Date.now(),
              capped: fresh?.capped,
            } as unknown as JSONValue);
          }
        } catch (err) {
          console.error('[triage] onMessage error:', err);
          hook.postMessage({
            type: 'ERROR',
            message: 'Failed to load queue. Please try again.',
          } as unknown as JSONValue);
        }
      },
      // onUnmount fires before the invalidate-triggered re-render, so webViewOpen
      // is already false when the next render runs — preventing an immediate remount.
      onUnmount: () => setWebViewOpen(false),
    });

    if (webViewOpen) {
      webView.mount();
    }

    // Fallback blocks UI — visible while the WebView loads, or after the user closes it.
    return Devvit.createElement(
      'vstack',
      { height: '100%', width: '100%', alignment: 'center middle', gap: 'medium' },
      Devvit.createElement('text', { size: 'large', weight: 'bold' }, 'Triage'),
      ...(!webViewOpen
        ? [Devvit.createElement(
            'button',
            { onPress: () => setWebViewOpen(true) },
            'Open Triage'
          )]
        : [])
    );
  },
});

// ─── Mod Menu Item — Open Triage ─────────────────────────────────────────────
Devvit.addMenuItem({
  label: 'Open Triage',
  location: 'subreddit',
  forUserType: 'moderator',
  onPress: async (_event, context) => {
    const { reddit, ui } = context;
    try {
      const subreddit = await reddit.getCurrentSubreddit();
      const post = await reddit.submitPost({
        subredditName: subreddit.name,
        title: 'Triage - Mod Queue Priority View',
        preview: Devvit.createElement(
          'vstack',
          { height: '100%', width: '100%', alignment: 'center middle' },
          Devvit.createElement('text', { size: 'large' }, 'Loading Triage...')
        ),
      });
      ui.showToast('Triage opened!');
      ui.navigateTo(post);
    } catch (err) {
      console.error('[triage] Open Triage error:', err);
      ui.showToast('Failed to open Triage.');
    }
  },
});

// ─── Mod Menu Item — Seed Demo Data ──────────────────────────────────────────
// Remove before publishing to App Directory.
Devvit.addMenuItem({
  label: 'Seed Triage Demo Data',
  location: 'subreddit',
  forUserType: 'moderator',
  onPress: async (_event, context) => {
    const { reddit, ui } = context;

    try {
      const subreddit = await reddit.getCurrentSubreddit();

      const existing = await getCachedQueue(context, subreddit.name);
      if (existing && existing.items.length >= 5) {
        ui.showToast('Queue already seeded. Clear existing posts first.');
        return;
      }

      const demoItems = [
        { title: 'I have been thinking about ending my life', reportReason: 'self-harm' },
        { title: 'Threatening messages being sent to multiple users in comments', reportReason: 'harassment' },
        { title: 'This post contains completely false medical information', reportReason: 'misinformation' },
        { title: 'This is clearly off topic for this subreddit', reportReason: 'off-topic' },
        { title: 'Repost from last week - same image different account', reportReason: 'spam' },
      ];

      ui.showToast('Seeding demo data...');

      for (const item of demoItems) {
        try {
          const post = await reddit.submitPost({
            subredditName: subreddit.name,
            title: item.title,
            text: 'Demo post created by Triage seed tool.',
          });
          await (reddit as any).report(post, { reason: item.reportReason });
        } catch (postErr) {
          console.error(`[triage] Failed to seed post: ${item.title}`, postErr);
        }
      }

      await refreshQueue(context);
      ui.showToast('Demo data seeded! Open Triage to see sorted results.');
    } catch (err) {
      console.error('[triage] Seed Demo Data error:', err);
      ui.showToast('Seeding failed. Check console.');
    }
  },
});

// ─── Mod Menu Item — Clear Queue Cache ───────────────────────────────────────
// Remove before publishing to App Directory.
Devvit.addMenuItem({
  label: 'Clear Triage Queue',
  location: 'subreddit',
  forUserType: 'moderator',
  onPress: async (_event, context) => {
    const { reddit, ui } = context;
    const subreddit = await reddit.getCurrentSubreddit();
    await context.redis.del(getRedisKey(subreddit.name));
    await context.redis.del(getMetaKey(subreddit.name));
    ui.showToast('Queue cache cleared. Refresh Triage to reload.');
  },
});

export default Devvit;