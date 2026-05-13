import { Devvit, TriggerContext, useWebView, useState } from '@devvit/public-api';
import { refreshQueue, getCachedQueue, getRedisKey, getMetaKey, getSeenKey, sendWeeklyDigest } from './scheduler.js';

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
      cron: '0 9 * * 1',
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

// ─── Custom Post Type ─────────────────────────────────────────────────────────
Devvit.addCustomPostType({
  name: 'Triage',
  height: 'tall',
  render: (_context) => {
    const [webViewOpen, setWebViewOpen] = useState(false);

    const webView = useWebView({
      url: 'index.html',
      onMessage: (_message) => {},
      onUnmount: () => setWebViewOpen(false),
    });
      if (webViewOpen) {
      webView.mount();
    }

    return Devvit.createElement(
      'vstack',
      { height: '100%', width: '100%', alignment: 'center middle' },
      Devvit.createElement('button', { onPress: () => setWebViewOpen(true) }, 'Open Triage')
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
      const post = await (reddit as any).submitPost({
        subredditName: subreddit.name,
        title: 'Triage - Mod Queue Priority View',
      });
      ui.showToast('Triage opened!');
      ui.navigateTo(post);
    } catch (err) {
      console.error('[triage] Open Triage error:', err);
      ui.showToast('Failed to open Triage.');
    }
  },
});

export default Devvit;