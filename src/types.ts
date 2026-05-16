// Severity tiers drive badge colors and sort order.
export type Tier = 'urgent' | 'review' | 'routine';

// A single mod queue item after scoring.
export interface ScoredQueueItem {
  postId: string;
  title: string;
  permalink: string;
  author: string;
  subredditName: string;
  contentSnippet?: string;
  source?: 'modqueue' | 'subreddit';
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
  aiThreatScore?: number;
  aiThreatLevel?: 'normal' | 'routine' | 'review' | 'severe' | 'crisis';
  aiReason?: string;
  aiModel?: string;
  aiScoredAt?: number;
  aiPromoted?: boolean;
}

// Message types for WebView <-> Devvit backend communication.
export type DevvitToWebMessage =
  | { type: 'QUEUE_DATA'; items: ScoredQueueItem[]; cachedAt: number; capped?: boolean }
  | { type: 'LOADING' }
  | { type: 'ERROR'; message: string }
  | { type: 'MODERATE_SUCCESS'; postId: string; action: 'approve' | 'remove' }
  | { type: 'MODERATE_ERROR'; postId: string; message: string };

export type WebToDevvitMessage =
  | { type: 'READY' }
  | { type: 'REFRESH' }
  | { type: 'NAVIGATE'; url: string }
  | { type: 'MODERATE'; action: 'approve' | 'remove'; postId: string };
