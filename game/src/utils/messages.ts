import { navigateTo } from '@devvit/web/client';

export type Tier = 'urgent' | 'review' | 'routine';

export interface ScoredQueueItem {
  postId: string;
  title: string;
  permalink: string;
  author: string;
  subredditName: string;
  tier: Tier;
  score: number;
  userReportReasons: string[];
  modReportReasons: string[];
  topReason: string;
  reportCount: number;
  createdAt: number;
  cachedAt: number;
  lastSeenAt?: number;
  aiTier?: Tier;
  aiConfidence?: number;
  aiReason?: string;
  aiModel?: string;
  aiScoredAt?: number;
  aiPromoted?: boolean;
}

export interface QueueResponse {
  items: ScoredQueueItem[];
  cachedAt: number;
  capped?: boolean;
}

export interface ActionRecord {
  postId: string;
  title: string;
  action: 'approve' | 'remove';
  timestamp: number;
  permalink?: string;
  reason?: string;
  author?: string;
}

export async function fetchQueue(): Promise<QueueResponse> {
  const res = await fetch('/api/queue');
  if (!res.ok) throw new Error(`Queue fetch failed: ${res.status}`);
  return res.json() as Promise<QueueResponse>;
}

export async function refreshQueue(): Promise<QueueResponse> {
  const res = await fetch('/api/queue/refresh', { method: 'POST' });
  if (!res.ok) throw new Error(`Queue refresh failed: ${res.status}`);
  return res.json() as Promise<QueueResponse>;
}

export async function moderatePost(postId: string, action: 'approve' | 'remove', title?: string): Promise<void> {
  const res = await fetch('/api/moderate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId, action, title }),
  });
  if (!res.ok) throw new Error(`Moderate failed: ${res.status}`);
}

export async function bulkModeratePosts(postIds: string[], action: 'approve' | 'remove'): Promise<void> {
  const res = await fetch('/api/moderate/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postIds, action }),
  });
  if (!res.ok) throw new Error(`Bulk moderate failed: ${res.status}`);
}

export async function fetchActions(): Promise<ActionRecord[]> {
  const res = await fetch('/api/actions');
  if (!res.ok) throw new Error(`Actions fetch failed: ${res.status}`);
  const data = await res.json() as { actions: ActionRecord[] };
  return data.actions;
}

export async function undoAction(postId: string, originalAction: 'approve' | 'remove', timestamp: number): Promise<void> {
  const res = await fetch('/api/undo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId, originalAction, timestamp }),
  });
  if (!res.ok) throw new Error(`Undo failed: ${res.status}`);
}

export function navigateToUrl(url: string): void {
  navigateTo(url);
}

export async function loadTestData(): Promise<void> {
  const res = await fetch('/api/test-data/load', { method: 'POST' });
  if (!res.ok) throw new Error(`Load test data failed: ${res.status}`);
}

export async function scanRecentPosts(): Promise<QueueResponse> {
  const res = await fetch('/api/test-data/scan-posts', { method: 'POST' });
  if (!res.ok) throw new Error(`Scan recent posts failed: ${res.status}`);
  return res.json() as Promise<QueueResponse>;
}

export async function clearTestData(): Promise<void> {
  const res = await fetch('/api/test-data/clear', { method: 'POST' });
  if (!res.ok) throw new Error(`Clear test data failed: ${res.status}`);
}

export async function sendTestDigest(): Promise<void> {
  const res = await fetch('/api/test-digest', { method: 'POST' });
  if (!res.ok) throw new Error(`Test digest failed: ${res.status}`);
}
