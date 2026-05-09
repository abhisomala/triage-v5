import type { TriggerContext } from '@devvit/public-api';
import { fetchModQueue } from './queue.js';
import { scoreQueueItem, sortScoredItems } from './scorer.js';
import type { ScoredQueueItem } from './types.js';

// Redis key pattern: triage:{subredditName}:queue
export function getRedisKey(subredditName: string): string {
  return `triage:${subredditName}:queue`;
}

// Metadata key for when the cache was last written
export function getMetaKey(subredditName: string): string {
  return `triage:${subredditName}:meta`;
}

// Feature: last seen key per post — set by ModAction trigger when a mod actions an item
export function getSeenKey(subredditName: string, postId: string): string {
  return `triage:${subredditName}:seen:${postId}`;
}

// Feature I2: rate-limit key for crisis modmail notifications
// TTL: 30 minutes — prevents repeated notifications while the crisis item is still in queue
function getCrisisNotifiedKey(subredditName: string): string {
  return `triage:${subredditName}:crisis_notified`;
}

// Feature I2: tight crisis subset — same as frontend CrisisBanner
// "kill myself" and "end my life" removed: too common in casual hyperbolic language
const CRISIS_KEYWORDS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'selfharm',
];

function containsCrisisContent(item: ScoredQueueItem): boolean {
  const allReasons = [
    ...item.userReportReasons,
    ...item.modReportReasons,
    item.topReason,
  ].map((r) => r.toLowerCase());

  return CRISIS_KEYWORDS.some((keyword) =>
    allReasons.some((reason) => reason.includes(keyword))
  );
}

/**
 * Runs on schedule. Fetches the mod queue, scores all items, writes to Redis.
 * Also triggers crisis modmail notification if new crisis content is detected.
 */
export async function refreshQueue(context: TriggerContext): Promise<void> {
  try {
    const subreddit = await context.reddit.getCurrentSubreddit();
    const subredditName = subreddit.name;

    console.log(`[triage] Refreshing queue for r/${subredditName}`);

    const rawItems = await fetchModQueue(context);
    const scoredItems: ScoredQueueItem[] = rawItems.map(scoreQueueItem);
    const sortedItems = sortScoredItems(scoredItems);

    // Write scored queue and timestamp to Redis
    await context.redis.set(getRedisKey(subredditName), JSON.stringify(sortedItems));
    await context.redis.set(getMetaKey(subredditName), String(Date.now()));

    console.log(`[triage] Cached ${sortedItems.length} items for r/${subredditName}`);

    // Feature I2: crisis modmail notification with 30-min rate limit
    await maybeSendCrisisNotification(context, subredditName, sortedItems);
  } catch (err) {
    console.error('[triage] refreshQueue error:', err);
  }
}

/**
 * Sends a modmail notification if crisis content is detected and
 * no notification has been sent in the past 30 minutes.
 */
async function maybeSendCrisisNotification(
  context: TriggerContext,
  subredditName: string,
  items: ScoredQueueItem[]
): Promise<void> {
  try {
    const crisisItems = items.filter(containsCrisisContent);
    if (crisisItems.length === 0) return;

    // Check rate-limit flag — if it exists, we already notified recently
    const notifiedKey = getCrisisNotifiedKey(subredditName);
    const alreadyNotified = await context.redis.get(notifiedKey);
    if (alreadyNotified) return;

    const count = crisisItems.length;
    const label = count === 1 ? '1 item' : `${count} items`;

    // Send modmail to the mod team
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

    // Set rate-limit flag with 30-minute TTL (1800 seconds)
    await context.redis.set(notifiedKey, '1', { expiration: new Date(Date.now() + 1800 * 1000) });

    console.log(`[triage] Crisis notification sent for r/${subredditName} (${count} items)`);
  } catch (err) {
    // Don't let notification failure break the main refresh
    console.error('[triage] maybeSendCrisisNotification error:', err);
  }
}

/**
 * Reads the cached scored queue from Redis.
 * Attaches lastSeenAt timestamps from per-post seen keys.
 * Returns null if cache is empty or not yet populated.
 */
export async function getCachedQueue(
  context: TriggerContext,
  subredditName: string
): Promise<{ items: ScoredQueueItem[]; cachedAt: number } | null> {
  try {
    const [raw, metaRaw] = await Promise.all([
      context.redis.get(getRedisKey(subredditName)),
      context.redis.get(getMetaKey(subredditName)),
    ]);

    if (!raw) return null;

    const items: ScoredQueueItem[] = JSON.parse(raw);
    const cachedAt = metaRaw ? parseInt(metaRaw, 10) : Date.now();

    // Attach lastSeenAt from per-post Redis keys
    const itemsWithSeen = await Promise.all(
      items.map(async (item) => {
        try {
          const seenRaw = await context.redis.get(getSeenKey(subredditName, item.postId));
          if (seenRaw) {
            return { ...item, lastSeenAt: parseInt(seenRaw, 10) };
          }
        } catch {
          // Non-fatal — just omit lastSeenAt for this item
        }
        return item;
      })
    );

    return { items: itemsWithSeen, cachedAt };
  } catch (err) {
    console.error('[triage] getCachedQueue error:', err);
    return null;
  }
}
