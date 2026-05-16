import type { TriggerContext } from '@devvit/public-api';
import { REVIEW_KEYWORDS, ROUTINE_KEYWORDS, URGENT_KEYWORDS } from './keywords.js';

export interface RawQueueItem {
  postId: string;
  title: string;
  permalink: string;
  author: string;
  subredditName: string;
  contentSnippet?: string;
  source?: 'modqueue' | 'subreddit';
  userReportReasons: string[];
  modReportReasons: string[];
  createdAt: number;
}

// Hard cap on items fetched per queue pull.
// The Devvit listing is an async iterable that handles pagination internally.
// We break at 500 and warn in the log if hit.
const QUEUE_FETCH_LIMIT = 500;
const SUBREDDIT_SCAN_LIMIT = 100;

export async function fetchQueueCandidates(context: TriggerContext): Promise<RawQueueItem[]> {
  const [modQueueItems, subredditItems] = await Promise.all([
    fetchModQueue(context),
    fetchRecentSubredditPosts(context),
  ]);

  const byPostId = new Map<string, RawQueueItem>();
  for (const item of [...subredditItems, ...modQueueItems]) {
    const existing = byPostId.get(item.postId);
    if (!existing) {
      byPostId.set(item.postId, item);
      continue;
    }

    byPostId.set(item.postId, {
      ...existing,
      ...item,
      userReportReasons: uniqueStrings([...existing.userReportReasons, ...item.userReportReasons]),
      modReportReasons: uniqueStrings([...existing.modReportReasons, ...item.modReportReasons]),
      source: item.source === 'modqueue' || existing.source === 'modqueue' ? 'modqueue' : 'subreddit',
    });
  }

  return [...byPostId.values()];
}

/**
 * Fetches the current mod queue for the subreddit and normalizes each item
 * into RawQueueItem shape for the scorer.
 *
 * VERIFICATION NOTE (Day 3):
 * If getReportedContent throws "method not found", run this to see all available methods:
 *   console.log(Object.keys(context.reddit))
 * Candidates: getReportedContent, getModerationQueue, getModQueue, getReports
 *
 * To inspect raw field names on the Post object:
 *   const listing = await context.reddit.getReportedContent(...)
 *   for await (const post of listing) {
 *     console.log(JSON.stringify(post, null, 2));
 *     break;
 *   }
 * Look for: userReportReasons, modReportReasons, user_reports, mod_reports
 * Update normalizePost() field names if they differ.
 */
export async function fetchModQueue(context: TriggerContext): Promise<RawQueueItem[]> {
  const subreddit = await context.reddit.getCurrentSubreddit();
  const subredditName = subreddit.name;

  try {
    // getModQueue returns posts currently awaiting mod review (reported, spam-filtered, etc.)
    const listing = context.reddit.getModQueue({
      type: 'post',
      subreddit: subredditName,
      limit: QUEUE_FETCH_LIMIT,
    });

    const items: RawQueueItem[] = [];

    for await (const post of listing) {
      const normalized = normalizePost(post, subredditName);
      if (normalized) items.push(normalized);
      if (items.length >= QUEUE_FETCH_LIMIT) {
        console.log(`[triage] WARNING: queue cap hit at ${QUEUE_FETCH_LIMIT} items — some items may not be scored`);
        break;
      }
    }

    console.log(`[triage] fetchModQueue: ${items.length} items for r/${subredditName}`);
    return items;
  } catch (err) {
    console.error('[triage] fetchModQueue error:', err);
    // Return empty array on failure — scheduler will retry on next interval
    return [];
  }
}

export async function fetchRecentSubredditPosts(context: TriggerContext): Promise<RawQueueItem[]> {
  const subreddit = await context.reddit.getCurrentSubreddit();
  const subredditName = subreddit.name;

  try {
    const listing = context.reddit.getNewPosts({
      subredditName,
      limit: SUBREDDIT_SCAN_LIMIT,
    });

    const items: RawQueueItem[] = [];
    let scanned = 0;

    for await (const post of listing) {
      scanned += 1;
      const normalized = normalizeRecentPost(post, subredditName);
      if (normalized) items.push(normalized);
      if (scanned >= SUBREDDIT_SCAN_LIMIT) break;
    }

    console.log(`[triage] fetchRecentSubredditPosts: ${items.length}/${scanned} recent posts for r/${subredditName}`);
    return items;
  } catch (err) {
    console.error('[triage] fetchRecentSubredditPosts error:', err);
    return [];
  }
}

/**
 * Normalizes a raw Devvit Post object into RawQueueItem.
 * Handles field name variations defensively.
 * Returns null for items missing required fields (deleted posts, etc).
 */
export function normalizePost(post: any, subredditName: string): RawQueueItem | null {
  if (!post || !post.id) return null;

  // Handle both camelCase (Devvit SDK) and snake_case (raw Reddit API) field names.
  // Reddit's raw API returns user_reports as [[reason, count], ...] tuples.
  const userReportReasons: string[] = safeStringArray(
    post.userReportReasons ??
    post.user_reports?.map((r: any) => (Array.isArray(r) ? r[0] : r)) ??
    []
  );

  const modReportReasons: string[] = safeStringArray(
    post.modReportReasons ??
    post.mod_reports?.map((r: any) => (Array.isArray(r) ? r[0] : r)) ??
    []
  );

  // Skip items with no reports — they are automod-filtered, not user-reported.
  // Remove this check if you want all queue items regardless of report status.
  if (userReportReasons.length === 0 && modReportReasons.length === 0) {
    return null;
  }

  const permalink = post.permalink
    ? `https://reddit.com${post.permalink}`
    : post.url ?? `https://reddit.com/r/${subredditName}`;

  // Devvit returns createdAt as a Date object; raw API returns Unix seconds
  const createdAt =
    post.createdAt instanceof Date
      ? post.createdAt.getTime()
      : typeof post.createdAt === 'number'
      ? post.createdAt * 1000
      : Date.now();

  return {
    postId: String(post.id),
    title: String(post.title ?? 'Untitled'),
    permalink,
    author: String(post.authorName ?? post.author ?? 'unknown'),
    subredditName,
    contentSnippet: getContentSnippet(post),
    source: 'modqueue',
    userReportReasons,
    modReportReasons,
    createdAt,
  };
}

function normalizeRecentPost(post: any, subredditName: string): RawQueueItem | null {
  if (!post || !post.id) return null;
  if (post.removed === true || post.spam === true) return null;

  const permalink = post.permalink
    ? `https://reddit.com${post.permalink}`
    : post.url ?? `https://reddit.com/r/${subredditName}`;

  const createdAt =
    post.createdAt instanceof Date
      ? post.createdAt.getTime()
      : typeof post.createdAt === 'number'
      ? post.createdAt * 1000
      : Date.now();

  const inferredReasons = inferAttentionReasons(post);

  return {
    postId: String(post.id),
    title: String(post.title ?? 'Untitled'),
    permalink,
    author: String(post.authorName ?? post.author ?? 'unknown'),
    subredditName,
    contentSnippet: getContentSnippet(post),
    source: 'subreddit',
    userReportReasons: inferredReasons.length > 0 ? inferredReasons : ['recent subreddit post'],
    modReportReasons: [],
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

function getContentSnippet(post: any): string | undefined {
  const body = String(post.body ?? post.selftext ?? '').trim();
  return body ? body.slice(0, 800) : undefined;
}

// Ensures output is always string[], regardless of what the API returns
function safeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item != null)
    .map((item) => String(item))
    .filter((item) => item.length > 0);
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
