import { Tier, ScoredQueueItem } from './types.js';
import { URGENT_KEYWORDS, REVIEW_KEYWORDS } from './keywords.js';

interface RawQueueItem {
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

// Checks if any string in the reasons array contains the keyword (case-insensitive)
function reasonsContainKeyword(reasons: string[], keyword: string): boolean {
  const lower = keyword.toLowerCase();
  return reasons.some((r) => r.toLowerCase().includes(lower));
}

// Classify a set of report reasons into a severity tier
function classifyReasons(
  userReportReasons: string[],
  modReportReasons: string[],
  customUrgentKeywords: string[] = [],
  customReviewKeywords: string[] = [],
  promoteToUrgent: string[] = [],
  demoteToRoutine: string[] = []
): { tier: Tier; topReason: string } {
  const allReasons = [...modReportReasons, ...userReportReasons];

  // Check demotions — explicit override to routine (runs before all other logic)
  for (const keyword of demoteToRoutine) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const match = allReasons.find((r) => r.toLowerCase().includes(keyword)) ?? keyword;
      return { tier: 'routine', topReason: match };
    }
  }

  // Check promotions — explicit override to urgent
  for (const keyword of promoteToUrgent) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const match = allReasons.find((r) => r.toLowerCase().includes(keyword)) ?? keyword;
      return { tier: 'urgent', topReason: match };
    }
  }

  if (modReportReasons.length > 0) {
    // Check urgent keywords
    for (const keyword of [...customUrgentKeywords, ...URGENT_KEYWORDS]) {
      if (reasonsContainKeyword(modReportReasons, keyword)) {
        const match = modReportReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
        return { tier: 'urgent', topReason: match };
      }
    }
    // Check review keywords
    for (const keyword of [...customReviewKeywords, ...REVIEW_KEYWORDS]) {
      if (reasonsContainKeyword(modReportReasons, keyword)) {
        const match = modReportReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
        return { tier: 'review', topReason: match };
      }
    }
    // Mod flagged but no keyword match — routine
    return { tier: 'routine', topReason: modReportReasons[0] };
  }

  // Check custom urgent keywords first (subreddit-specific overrides)
  for (const keyword of customUrgentKeywords) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason = allReasons.find((r) => r.toLowerCase().includes(keyword)) ?? keyword;
      return { tier: 'urgent', topReason: matchingReason };
    }
  }

  // Check custom review keywords
  for (const keyword of customReviewKeywords) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason = allReasons.find((r) => r.toLowerCase().includes(keyword)) ?? keyword;
      return { tier: 'review', topReason: matchingReason };
    }
  }

  // Check default urgent keywords
  for (const keyword of URGENT_KEYWORDS) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason =
        allReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
      return { tier: 'urgent', topReason: matchingReason };
    }
  }

  // Check default review keywords
  for (const keyword of REVIEW_KEYWORDS) {
    if (reasonsContainKeyword(allReasons, keyword)) {
      const matchingReason =
        allReasons.find((r) => r.toLowerCase().includes(keyword.toLowerCase())) ?? keyword;
      return { tier: 'review', topReason: matchingReason };
    }
  }

  // Default to routine
  const topReason = allReasons[0] ?? 'Reported';
  return { tier: 'routine', topReason };
}

// Numeric score per tier — used for sorting within mixed-tier views
const TIER_SCORES: Record<Tier, number> = {
  urgent: 100,
  review: 50,
  routine: 10,
};

// Main scoring function — takes a raw queue item, returns a fully scored item
export function scoreQueueItem(
  raw: RawQueueItem,
  customUrgentKeywords: string[] = [],
  customReviewKeywords: string[] = [],
  promoteToUrgent: string[] = [],
  demoteToRoutine: string[] = []
): ScoredQueueItem {
  const { tier, topReason } = classifyReasons(
    raw.userReportReasons,
    raw.modReportReasons,
    customUrgentKeywords,
    customReviewKeywords,
    promoteToUrgent,
    demoteToRoutine
  );

  return {
    postId: raw.postId,
    title: raw.title,
    permalink: raw.permalink,
    author: raw.author,
    subredditName: raw.subredditName,
    contentSnippet: raw.contentSnippet,
    source: raw.source,
    tier,
    score: TIER_SCORES[tier],
    userReportReasons: raw.userReportReasons,
    modReportReasons: raw.modReportReasons,
    topReason,
    reportCount: raw.userReportReasons.length + raw.modReportReasons.length,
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
