// Mirror of src/types.ts — kept in sync manually.
// Cannot import directly from backend because this runs in the browser.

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
  reportCount: number;     // total reports: userReportReasons.length + modReportReasons.length
  createdAt: number;
  cachedAt: number;
  lastSeenAt?: number;     // Unix timestamp ms — when a mod last actioned this, undefined = unreviewed
}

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

// Send a message from WebView to Devvit backend
export function sendToDevvit(message: WebToDevvitMessage): void {
  window.parent.postMessage(message, '*');
}

// Register a handler for messages coming from Devvit backend to WebView.
// Devvit wraps outbound messages as: { type: 'devvit-message', data: { message: payload } }
export function onDevvitMessage(
  handler: (message: DevvitToWebMessage) => void
): () => void {
  const listener = (event: MessageEvent) => {
    if (event.data?.type !== 'devvit-message') return;
    const payload = event.data?.data?.message;
    if (payload && typeof payload === 'object' && 'type' in payload) {
      handler(payload as DevvitToWebMessage);
    }
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
