import type { TriggerContext } from '@devvit/public-api';
import { fetchQueueCandidates } from './queue.js';
import { scoreQueueItem, sortScoredItems } from './scorer.js';
import { applyGeminiShadowScoring, getGeminiApiKey } from './aiScorer.js';
import type { ScoredQueueItem } from './types.js';

export function getRedisKey(subredditName: string): string {
  return `triage:${subredditName}:queue`;
}

export function getMetaKey(subredditName: string): string {
  return `triage:${subredditName}:meta`;
}

export function getSeenKey(subredditName: string, postId: string): string {
  return `triage:${subredditName}:seen:${postId}`;
}

function getCrisisNotifiedKey(subredditName: string): string {
  return `triage:${subredditName}:crisis_notified`;
}

function getWeeklySeenKey(subredditName: string, postId: string): string {
  return `triage:${subredditName}:weekly_seen:${postId}`;
}

const CRISIS_KEYWORDS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'selfharm',
];

function containsCrisisContent(item: ScoredQueueItem): boolean {
  if ((item.aiThreatScore ?? 0) >= 95) return true;

  const allReasons = [
    ...item.userReportReasons,
    ...item.modReportReasons,
    item.topReason,
  ].map((r) => r.toLowerCase());

  return CRISIS_KEYWORDS.some((keyword) =>
    allReasons.some((reason) => reason.includes(keyword))
  );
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

export async function refreshQueue(context: TriggerContext): Promise<void> {
  try {
    const subreddit = await context.reddit.getCurrentSubreddit();
    const subredditName = subreddit.name;

    console.log(`[triage] Refreshing queue for r/${subredditName}`);

    let customUrgent: string[] = [];
    let customReview: string[] = [];
    let promoteToUrgent: string[] = [];
    let demoteToRoutine: string[] = [];
    try {
      const urgentSetting = await context.settings.get<string>('custom_urgent_keywords');
      const reviewSetting = await context.settings.get<string>('custom_review_keywords');
      const routineAsUrgent = await context.settings.get<string>('routine_as_urgent');
      const urgentAsRoutine = await context.settings.get<string>('urgent_as_routine');
      if (urgentSetting) customUrgent = urgentSetting.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
      if (reviewSetting) customReview = reviewSetting.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
      if (routineAsUrgent) promoteToUrgent = routineAsUrgent.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
      if (urgentAsRoutine) demoteToRoutine = urgentAsRoutine.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
    } catch {
      // Settings may be unavailable immediately after install; defaults still work.
    }

    const rawItems = await fetchQueueCandidates(context);
    const scoredItems: ScoredQueueItem[] = rawItems.map(item =>
      scoreQueueItem(item, customUrgent, customReview, promoteToUrgent, demoteToRoutine)
    );
    const geminiApiKey = await getGeminiApiKey(context.settings);
    const shadowItems = await applyGeminiShadowScoring(scoredItems, geminiApiKey);
    const sortedItems = sortScoredItems(shadowItems.filter(shouldShowQueueItem));

    await context.redis.set(getRedisKey(subredditName), JSON.stringify(sortedItems));
    await context.redis.set(getMetaKey(subredditName), String(Date.now()));
    await context.redis.set(`triage:${subredditName}:capped`, rawItems.length >= 500 ? '1' : '0');

    console.log(`[triage] Cached ${sortedItems.length} items for r/${subredditName}`);

    await updateWeeklyStats(context, subredditName, sortedItems);
    await maybeSendCrisisNotification(context, subredditName, sortedItems);
  } catch (err) {
    console.error('[triage] refreshQueue error:', err);
  }
}

async function updateWeeklyStats(
  context: TriggerContext,
  subredditName: string,
  items: ScoredQueueItem[]
): Promise<void> {
  const weeklyBase = `triage:${subredditName}:weekly`;
  const newItems: ScoredQueueItem[] = [];

  try {
    for (const item of items) {
      const seenKey = getWeeklySeenKey(subredditName, item.postId);
      const seen = await context.redis.get(seenKey);
      if (seen) continue;

      newItems.push(item);
      await context.redis.set(seenKey, '1', {
        expiration: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000),
      });
    }

    if (newItems.length === 0) return;

    const urgentCount = newItems.filter(i => i.tier === 'urgent').length;
    const reviewCount = newItems.filter(i => i.tier === 'review').length;
    const routineCount = newItems.filter(i => i.tier === 'routine').length;
    const crisisCount = newItems.filter(containsCrisisContent).length;

    const [eu, er, ero, et, ec] = await Promise.all([
      context.redis.get(`${weeklyBase}:urgent`),
      context.redis.get(`${weeklyBase}:review`),
      context.redis.get(`${weeklyBase}:routine`),
      context.redis.get(`${weeklyBase}:total`),
      context.redis.get(`${weeklyBase}:crisis`),
    ]);

    await Promise.all([
      context.redis.set(`${weeklyBase}:urgent`, String(parseInt(eu ?? '0', 10) + urgentCount)),
      context.redis.set(`${weeklyBase}:review`, String(parseInt(er ?? '0', 10) + reviewCount)),
      context.redis.set(`${weeklyBase}:routine`, String(parseInt(ero ?? '0', 10) + routineCount)),
      context.redis.set(`${weeklyBase}:total`, String(parseInt(et ?? '0', 10) + newItems.length)),
      context.redis.set(`${weeklyBase}:crisis`, String(parseInt(ec ?? '0', 10) + crisisCount)),
    ]);
  } catch (err) {
    console.error('[triage] weekly counter update error:', err);
  }
}

async function maybeSendCrisisNotification(
  context: TriggerContext,
  subredditName: string,
  items: ScoredQueueItem[]
): Promise<void> {
  try {
    const crisisItems = items.filter(containsCrisisContent);
    if (crisisItems.length === 0) return;

    const notifiedKey = getCrisisNotifiedKey(subredditName);
    const alreadyNotified = await context.redis.get(notifiedKey);
    if (alreadyNotified) return;

    const count = crisisItems.length;
    const label = count === 1 ? '1 item' : `${count} items`;

    await context.reddit.sendPrivateMessage({
      to: `r/${subredditName}`,
      subject: `[Triage] Crisis content detected in mod queue`,
      text: [
        `Triage has detected ${label} in your mod queue that may contain crisis-related content (self-harm, suicide).`,
        ``,
        `Please open Triage to review immediately.`,
        ``,
        `This notification will not repeat for 30 minutes.`,
      ].join('\n'),
    });

    await context.redis.set(notifiedKey, '1', { expiration: new Date(Date.now() + 1800 * 1000) });

    console.log(`[triage] Crisis notification sent for r/${subredditName} (${count} items)`);
  } catch (err) {
    console.error('[triage] maybeSendCrisisNotification error:', err);
  }
}

export interface WeeklyDigestStats {
  urgent: number;
  review: number;
  routine: number;
  total: number;
  crisis: number;
}

export function buildWeeklyDigestText(subredditName: string, stats: WeeklyDigestStats): string {
  const urgentPct = stats.total > 0 ? Math.round((stats.urgent / stats.total) * 100) : 0;
  const reviewPct = stats.total > 0 ? Math.round((stats.review / stats.total) * 100) : 0;
  const routinePct = stats.total > 0 ? Math.round((stats.routine / stats.total) * 100) : 0;

  return [
    `Weekly Triage summary for r/${subredditName}`,
    ``,
    `New reported posts seen: ${stats.total}`,
    `Urgent: ${stats.urgent} (${urgentPct}%)`,
    `Review: ${stats.review} (${reviewPct}%)`,
    `Routine: ${stats.routine} (${routinePct}%)`,
    `Crisis alerts: ${stats.crisis}`,
    ``,
    `Triage counted each reported post once for this weekly window, even if it stayed in the queue across multiple refreshes.`,
    `Crisis-related reports also trigger immediate modmail alerts when detected.`,
  ].join('\n');
}

export async function sendWeeklyDigest(context: TriggerContext): Promise<void> {
  try {
    const subreddit = await context.reddit.getCurrentSubreddit();
    const subredditName = subreddit.name;

    const weeklyBase = `triage:${subredditName}:weekly`;
    const [urgent, review, routine, total, crisis] = await Promise.all([
      context.redis.get(`${weeklyBase}:urgent`),
      context.redis.get(`${weeklyBase}:review`),
      context.redis.get(`${weeklyBase}:routine`),
      context.redis.get(`${weeklyBase}:total`),
      context.redis.get(`${weeklyBase}:crisis`),
    ]);

    const stats: WeeklyDigestStats = {
      urgent: parseInt(urgent ?? '0', 10),
      review: parseInt(review ?? '0', 10),
      routine: parseInt(routine ?? '0', 10),
      total: parseInt(total ?? '0', 10),
      crisis: parseInt(crisis ?? '0', 10),
    };

    if (stats.total === 0) return;

    await context.reddit.sendPrivateMessage({
      to: `r/${subredditName}`,
      subject: `[Triage] Weekly mod queue digest`,
      text: buildWeeklyDigestText(subredditName, stats),
    });

    await Promise.all([
      context.redis.set(`${weeklyBase}:urgent`, '0'),
      context.redis.set(`${weeklyBase}:review`, '0'),
      context.redis.set(`${weeklyBase}:routine`, '0'),
      context.redis.set(`${weeklyBase}:total`, '0'),
      context.redis.set(`${weeklyBase}:crisis`, '0'),
    ]);

    console.log(`[triage] Weekly digest sent for r/${subredditName}`);
  } catch (err) {
    console.error('[triage] sendWeeklyDigest error:', err);
  }
}

export async function getCachedQueue(
  context: TriggerContext,
  subredditName: string
): Promise<{ items: ScoredQueueItem[]; cachedAt: number; capped?: boolean } | null> {
  try {
    const [raw, metaRaw, cappedRaw] = await Promise.all([
      context.redis.get(getRedisKey(subredditName)),
      context.redis.get(getMetaKey(subredditName)),
      context.redis.get(`triage:${subredditName}:capped`),
    ]);

    if (!raw) return null;

    const items: ScoredQueueItem[] = JSON.parse(raw);
    const cachedAt = metaRaw ? parseInt(metaRaw, 10) : Date.now();
    const capped = cappedRaw === '1';

    const itemsWithSeen = await Promise.all(
      items.map(async (item) => {
        try {
          const seenRaw = await context.redis.get(getSeenKey(subredditName, item.postId));
          if (seenRaw) {
            return { ...item, lastSeenAt: parseInt(seenRaw, 10) };
          }
        } catch {
          // Non-fatal; just omit lastSeenAt for this item.
        }
        return item;
      })
    );

    return { items: itemsWithSeen, cachedAt, capped };
  } catch (err) {
    console.error('[triage] getCachedQueue error:', err);
    return null;
  }
}
