import { Tier, ScoredQueueItem } from './types.js';
import { URGENT_KEYWORDS, REVIEW_KEYWORDS } from './keywords.js';

interface RawQueueItem {
  postId: string;
  title: string;
  permalink: string;
  author: string;
  subredditName: string;
  userReportReasons: string[];
  modReportReasons: string[];
  createdAt: number;
}

// Checks if any string in the reasons array contains the keyword (case-insensitive)
function reasonsContainKeyword(reasons: string[], keyword: string): boolean {
  const lower = keyword.toLowerCase();
  return reasons.some((r) => r.toLowerCase().includes(lower));
}

// Classify a set of report reasons into a severity tier
function classifyReasons(
  userReportReasons: string[],
  modReportReasons: string[]
): { tier: Tier; topReason: string } {
  const allReasons = [...modReportReasons, ...userReportReasons];

  // Check urgent keywords
  for (const keyword of URGENT_KEYWORDS) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason =
        allReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
      console.log('[triage] classification result:', 'urgent', 'topReason:', matchingReason, 'matched keyword:', keyword);
      return { tier: 'urgent', topReason: matchingReason };
    }
  }

  // Check review keywords
  for (const keyword of REVIEW_KEYWORDS) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason =
        allReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
      console.log('[triage] classification result:', 'review', 'topReason:', matchingReason, 'matched keyword:', keyword);
      return { tier: 'review', topReason: matchingReason };
    }
  }

  // Default to routine
  const topReason = allReasons[0] ?? 'Reported';
  console.log('[triage] classification result:', 'routine', 'topReason:', topReason);
  return { tier: 'routine', topReason };
}

// Numeric score per tier — used for sorting within mixed-tier views
const TIER_SCORES: Record<Tier, number> = {
  urgent: 100,
  review: 50,
  routine: 10,
};

// Main scoring function — takes a raw queue item, returns a fully scored item
export function scoreQueueItem(raw: RawQueueItem): ScoredQueueItem {
  console.log('[triage] scoring item:', JSON.stringify({
    userReportReasons: raw.userReportReasons,
    modReportReasons: raw.modReportReasons,
    allReasons: [...raw.modReportReasons, ...raw.userReportReasons],
  }));
  const { tier, topReason } = classifyReasons(
    raw.userReportReasons,
    raw.modReportReasons
  );

  return {
    postId: raw.postId,
    title: raw.title,
    permalink: raw.permalink,
    author: raw.author,
    subredditName: raw.subredditName,
    tier,
    score: TIER_SCORES[tier],
    userReportReasons: raw.userReportReasons,
    modReportReasons: raw.modReportReasons,
    topReason,
    createdAt: raw.createdAt,
    cachedAt: Date.now(),
  };
}

// Sort scored items: by score descending, then by createdAt descending (newer first within same tier)
export function sortScoredItems(items: ScoredQueueItem[]): ScoredQueueItem[] {
  return [...items].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.createdAt - a.createdAt;
  });
}
