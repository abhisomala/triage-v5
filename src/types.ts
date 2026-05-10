// Severity tiers — these drive the badge colors and sort order
export type Tier = 'urgent' | 'review' | 'routine';

// A single mod queue item after scoring
export interface ScoredQueueItem {
  postId: string;
  title: string;
  permalink: string;       // Full Reddit URL e.g. https://reddit.com/r/sub/comments/...
  author: string;
  subredditName: string;
  tier: Tier;
  score: number;           // 100 = urgent, 50 = review, 10 = routine
  userReportReasons: string[];
  modReportReasons: string[];
  topReason: string;       // The most severe reason string to display on the card
  reportCount: number;     // total reports: userReportReasons.length + modReportReasons.length
  createdAt: number;       // Unix timestamp ms — used for tiebreaking within tiers
  cachedAt: number;        // Unix timestamp ms — when this item was last scored and cached
  lastSeenAt?: number;     // Unix timestamp ms — when a mod last actioned this item, undefined if unreviewed
}

// Message types for WebView <-> Devvit backend communication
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
