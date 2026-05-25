import { describe, it, expect } from 'vitest';
import { scoreQueueItem, sortScoredItems } from '../scorer.js';

// Minimal raw item to pass into scoreQueueItem. Tests override only the fields under test.
const BASE = {
  postId: 'abc123',
  title: 'Test post',
  permalink: 'https://reddit.com/r/test/comments/abc123/test_post',
  author: 'testuser',
  subredditName: 'test',
  userReportReasons: [] as string[],
  modReportReasons: [] as string[],
  createdAt: Date.now(),
};

// ─── Rule-based tier classification ──────────────────────────────────────────

describe('scoreQueueItem - mod report reasons', () => {
  it('"harassment" → urgent', () => {
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['harassment'] });
    expect(item.tier).toBe('urgent');
    expect(item.score).toBe(100);
    expect(item.topReason).toBe('harassment');
  });

  it('"self-harm" → urgent (crisis UI detection is a frontend concern, not scorer)', () => {
    // Crisis banner in App.tsx detects self-harm; scorer only sets tier = urgent.
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['self-harm'] });
    expect(item.tier).toBe('urgent');
    expect(item.score).toBe(100);
  });

  it('"spam" → routine (not in URGENT_KEYWORDS or REVIEW_KEYWORDS)', () => {
    // "spam" is in ROUTINE_KEYWORDS but that list is not imported by scorer.ts.
    // Because spam doesn't match urgent or review keyword lists, it falls through to
    // "mod flagged but no keyword match → routine".
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['spam'] });
    expect(item.tier).toBe('routine');
    expect(item.score).toBe(10);
  });

  it('"misinformation" → review', () => {
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['misinformation'] });
    expect(item.tier).toBe('review');
    expect(item.score).toBe(50);
  });

  it('"off-topic" → review (REVIEW_KEYWORDS contains off-topic; ROUTINE_KEYWORDS list is unused by scorer)', () => {
    // ROUTINE_KEYWORDS has 'off-topic', but scorer.ts does not import it.
    // REVIEW_KEYWORDS also has 'off-topic', so it matches review.
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['off-topic'] });
    expect(item.tier).toBe('review');
  });

  it('empty modReportReasons + empty userReportReasons → routine with fallback topReason', () => {
    const item = scoreQueueItem({ ...BASE, modReportReasons: [], userReportReasons: [] });
    expect(item.tier).toBe('routine');
    expect(item.score).toBe(10);
    expect(item.topReason).toBe('Reported');
  });
});

// ─── Custom keyword overrides ─────────────────────────────────────────────────

describe('scoreQueueItem - custom keyword overrides', () => {
  it('custom urgent keyword "raid" → urgent', () => {
    const item = scoreQueueItem(
      { ...BASE, modReportReasons: ['server raid in progress'] },
      ['raid'], // customUrgentKeywords
    );
    expect(item.tier).toBe('urgent');
    expect(item.topReason).toBe('server raid in progress');
  });

  it('custom urgent keyword is case-insensitive', () => {
    const item = scoreQueueItem(
      { ...BASE, modReportReasons: ['RAID'] },
      ['raid'],
    );
    expect(item.tier).toBe('urgent');
  });

  it('demoteToRoutine overrides self-harm → routine (demotion runs before all keyword logic)', () => {
    const item = scoreQueueItem(
      { ...BASE, modReportReasons: ['self-harm'] },
      [],          // customUrgentKeywords
      [],          // customReviewKeywords
      [],          // promoteToUrgent
      ['self-harm'], // demoteToRoutine
    );
    expect(item.tier).toBe('routine');
  });

  it('promoteToUrgent fires before keyword matching', () => {
    // "off-topic" would normally be review; promoting it overrides to urgent.
    const item = scoreQueueItem(
      { ...BASE, modReportReasons: ['off-topic'] },
      [],           // customUrgentKeywords
      [],           // customReviewKeywords
      ['off-topic'], // promoteToUrgent
    );
    expect(item.tier).toBe('urgent');
  });

  it('demotion takes priority over promotion when both match', () => {
    // demoteToRoutine runs first in classifyReasons - if both lists contain the same keyword,
    // demotion wins.
    const item = scoreQueueItem(
      { ...BASE, modReportReasons: ['harassment'] },
      [],
      [],
      ['harassment'], // promoteToUrgent
      ['harassment'], // demoteToRoutine - runs first
    );
    expect(item.tier).toBe('routine');
  });
});

// ─── Mixed reasons ────────────────────────────────────────────────────────────

describe('scoreQueueItem - mixed modReportReasons', () => {
  it('harassment + spam → urgent wins (urgent keyword matched first)', () => {
    const item = scoreQueueItem({
      ...BASE,
      modReportReasons: ['harassment', 'spam'],
    });
    expect(item.tier).toBe('urgent');
    expect(item.topReason).toBe('harassment');
  });

  it('misinformation + spam → review wins over routine', () => {
    const item = scoreQueueItem({
      ...BASE,
      modReportReasons: ['misinformation', 'spam'],
    });
    expect(item.tier).toBe('review');
  });

  it('harassment in userReportReasons (no modReportReasons) → urgent', () => {
    const item = scoreQueueItem({
      ...BASE,
      modReportReasons: [],
      userReportReasons: ['harassment'],
    });
    expect(item.tier).toBe('urgent');
  });
});

// ─── Output field correctness ─────────────────────────────────────────────────

describe('scoreQueueItem - output fields', () => {
  it('reportCount equals sum of both reason arrays', () => {
    const item = scoreQueueItem({
      ...BASE,
      modReportReasons: ['spam', 'off-topic'],
      userReportReasons: ['harassment'],
    });
    expect(item.reportCount).toBe(3);
  });

  it('postId, title, permalink, author, subredditName are passed through unchanged', () => {
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['spam'] });
    expect(item.postId).toBe(BASE.postId);
    expect(item.title).toBe(BASE.title);
    expect(item.permalink).toBe(BASE.permalink);
    expect(item.author).toBe(BASE.author);
    expect(item.subredditName).toBe(BASE.subredditName);
  });

  it('cachedAt is set to approximately now', () => {
    const before = Date.now();
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['spam'] });
    const after = Date.now();
    expect(item.cachedAt).toBeGreaterThanOrEqual(before);
    expect(item.cachedAt).toBeLessThanOrEqual(after);
  });

  it('aiTier, aiConfidence, aiReason are undefined (no AI scoring done by scoreQueueItem)', () => {
    const item = scoreQueueItem({ ...BASE, modReportReasons: ['spam'] });
    expect(item.aiTier).toBeUndefined();
    expect(item.aiConfidence).toBeUndefined();
    expect(item.aiReason).toBeUndefined();
  });
});

// ─── sortScoredItems tiebreaker ───────────────────────────────────────────────

describe('sortScoredItems', () => {
  it('higher-score tier sorts before lower-score tier', () => {
    const urgent = scoreQueueItem({ ...BASE, postId: 'u', modReportReasons: ['harassment'], createdAt: 1000 });
    const review = scoreQueueItem({ ...BASE, postId: 'r', modReportReasons: ['misinformation'], createdAt: 9000 });
    const routine = scoreQueueItem({ ...BASE, postId: 'ro', modReportReasons: ['spam'], createdAt: 9000 });
    const sorted = sortScoredItems([routine, review, urgent]);
    expect(sorted[0].postId).toBe('u');
    expect(sorted[1].postId).toBe('r');
    expect(sorted[2].postId).toBe('ro');
  });

  it('two urgent items: newer one (higher createdAt) ranks first', () => {
    const older = scoreQueueItem({
      ...BASE,
      postId: 'older',
      modReportReasons: ['harassment'],
      createdAt: 1_000_000,
    });
    const newer = scoreQueueItem({
      ...BASE,
      postId: 'newer',
      modReportReasons: ['harassment'],
      createdAt: 2_000_000,
    });
    const sorted = sortScoredItems([older, newer]);
    expect(sorted[0].postId).toBe('newer');
    expect(sorted[1].postId).toBe('older');
  });

  it('two routine items: newer one ranks first', () => {
    const old = scoreQueueItem({ ...BASE, postId: 'old', modReportReasons: ['spam'], createdAt: 100 });
    const fresh = scoreQueueItem({ ...BASE, postId: 'fresh', modReportReasons: ['spam'], createdAt: 999 });
    const sorted = sortScoredItems([old, fresh]);
    expect(sorted[0].postId).toBe('fresh');
  });

  it('does not mutate the original array', () => {
    const a = scoreQueueItem({ ...BASE, postId: 'a', modReportReasons: ['spam'], createdAt: 100 });
    const b = scoreQueueItem({ ...BASE, postId: 'b', modReportReasons: ['spam'], createdAt: 999 });
    const original = [a, b];
    const sorted = sortScoredItems(original);
    // original order must be preserved
    expect(original[0].postId).toBe('a');
    expect(sorted[0].postId).toBe('b');
  });
});
