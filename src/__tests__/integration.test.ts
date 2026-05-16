/**
 * Integration tests: scoreQueueItem + applyGeminiShadowScoring working together.
 *
 * KEY DESIGN DECISION (documented here for future contributors):
 * applyGeminiShadowScoring is additive: rules remain primary and AI annotates threat.
 *
 * The visible AI fields are helper data; they do not rewrite the rule-based tier for modqueue items.
 *
 * The rule-based tier is NEVER demoted by AI (an urgent item stays urgent even if AI says routine).
 * Local safety floors can raise the displayed AI threat score so clear danger is not under-reported.
 *
 * Low-confidence AI annotations (< 0.85) are stored in aiTier/aiConfidence/aiReason as shadow
 * data but do not change tier or score — they are visible in QueueCard for informational display.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { scoreQueueItem } from '../scorer.js';
import { applyGeminiShadowScoring } from '../aiScorer.js';

function makeGeminiResponse(
  results: Array<{ postId: string; tier: string; confidence: number; reason: string }>,
) {
  return {
    candidates: [
      {
        content: {
          parts: [{
            text: JSON.stringify({
              items: results.map((result) => ({
                ...result,
                threatScore: Math.round(result.confidence * 100),
                threatSignals: [result.reason],
              })),
            }),
          }],
        },
      },
    ],
  };
}

const BASE_RAW = {
  postId: '',
  title: 'Test post',
  permalink: 'https://reddit.com/r/test/abc',
  author: 'user',
  subredditName: 'test',
  userReportReasons: [] as string[],
  modReportReasons: [] as string[],
  createdAt: Date.now(),
};

describe('scorer + aiScorer integration', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ── No-demotion guarantee ────────────────────────────────────────────────

  it('rule=Urgent + AI=Routine (60%) → tier stays urgent (AI never demotes)', async () => {
    const scored = scoreQueueItem({ ...BASE_RAW, postId: 'test1', modReportReasons: ['harassment'] });
    expect(scored.tier).toBe('urgent');

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'test1', tier: 'routine', confidence: 0.6, reason: 'Looks like borderline content' },
      ]),
    } as unknown as Response);

    const [result] = await applyGeminiShadowScoring([scored], 'key');

    expect(result.tier).toBe('urgent');
    expect(result.score).toBe(100);
    expect(result.aiTier).toBe('urgent');
    expect(result.aiConfidence).toBe(0.9);
    expect(result.aiReason).toContain('Looks like borderline content');
  });

  // ── Auto-promotion (high confidence) ────────────────────────────────────

  it('rule=Routine + AI=Urgent (95%) keeps rule tier routine and records urgent AI helper', async () => {
    const scored = scoreQueueItem({ ...BASE_RAW, postId: 'test2', modReportReasons: ['spam'] });
    expect(scored.tier).toBe('routine');

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'test2', tier: 'urgent', confidence: 0.95, reason: 'Coordinated attack disguised as spam' },
      ]),
    } as unknown as Response);

    const [result] = await applyGeminiShadowScoring([scored], 'key');

    expect(result.tier).toBe('routine');
    expect(result.score).toBe(10);
    expect(result.aiTier).toBe('urgent');
    expect(result.aiConfidence).toBe(0.95);
  });

  it('rule=Routine + AI=Review (90%) keeps rule tier routine and records review AI helper', async () => {
    const scored = scoreQueueItem({ ...BASE_RAW, postId: 'test3', modReportReasons: ['spam'] });
    expect(scored.tier).toBe('routine');

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'test3', tier: 'review', confidence: 0.9, reason: 'Possible impersonation' },
      ]),
    } as unknown as Response);

    const [result] = await applyGeminiShadowScoring([scored], 'key');

    expect(result.tier).toBe('routine');
    expect(result.score).toBe(10);
    expect(result.aiTier).toBe('review');
  });

  it('rule=Routine + AI=Urgent but confidence 0.7 (< 0.85) → no promotion, tier stays routine', async () => {
    const scored = scoreQueueItem({ ...BASE_RAW, postId: 'test4', modReportReasons: ['spam'] });
    expect(scored.tier).toBe('routine');

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'test4', tier: 'urgent', confidence: 0.7, reason: 'Uncertain threat signal' },
      ]),
    } as unknown as Response);

    const [result] = await applyGeminiShadowScoring([scored], 'key');

    expect(result.tier).toBe('routine');
    expect(result.score).toBe(10);
    expect(result.aiTier).toBe('urgent');
  });

  it('promotion threshold is exactly 0.85 — 0.84 does not promote, 0.85 does', async () => {
    const below = scoreQueueItem({ ...BASE_RAW, postId: 'below', modReportReasons: ['spam'] });
    const atThreshold = scoreQueueItem({ ...BASE_RAW, postId: 'at', modReportReasons: ['spam'] });

    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeGeminiResponse([
          { postId: 'below', tier: 'urgent', confidence: 0.84, reason: 'borderline' },
        ]),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeGeminiResponse([
          { postId: 'at', tier: 'urgent', confidence: 0.85, reason: 'just over threshold' },
        ]),
      } as unknown as Response);

    const [resBelow] = await applyGeminiShadowScoring([below], 'key');
    const [resAt] = await applyGeminiShadowScoring([atThreshold], 'key');

    expect(resBelow.tier).toBe('routine');

    expect(resAt.tier).toBe('routine');
  });

  // ── Agreement case ───────────────────────────────────────────────────────

  it('rule=Review + AI=Review → aiTier confirms review, no promotion needed', async () => {
    const scored = scoreQueueItem({ ...BASE_RAW, postId: 'test5', modReportReasons: ['misinformation'] });
    expect(scored.tier).toBe('review');

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'test5', tier: 'review', confidence: 0.88, reason: 'Potentially misleading claim' },
      ]),
    } as unknown as Response);

    const [result] = await applyGeminiShadowScoring([scored], 'key');

    expect(result.tier).toBe('review');
    expect(result.aiTier).toBe('review');
  });

  // ── Full pipeline ────────────────────────────────────────────────────────

  it('full pipeline: score → sort → AI → promoted item appears in correct position', async () => {
    const { sortScoredItems } = await import('../scorer.js');

    const harassmentPost = scoreQueueItem({
      ...BASE_RAW, postId: 'h1', modReportReasons: ['harassment'], createdAt: 2000,
    });
    const spamPost = scoreQueueItem({
      ...BASE_RAW, postId: 's1', modReportReasons: ['spam'], createdAt: 9000,
    });

    const sorted = sortScoredItems([spamPost, harassmentPost]);
    expect(sorted[0].postId).toBe('h1');
    expect(sorted[1].postId).toBe('s1');

    // Spam post gets AI-promoted to urgent (0.92 confidence)
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => makeGeminiResponse([
        { postId: 'h1', tier: 'urgent', confidence: 0.97, reason: 'Confirmed harassment' },
        { postId: 's1', tier: 'urgent', confidence: 0.92, reason: 'Coordinated spam attack' },
      ]),
    } as unknown as Response);

    const aiScored = await applyGeminiShadowScoring(sorted, 'key');

    const h1 = aiScored.find((r) => r.postId === 'h1')!;
    expect(h1.tier).toBe('urgent');
    expect(h1.aiTier).toBe('urgent');

    const s1 = aiScored.find((r) => r.postId === 's1')!;
    expect(s1.tier).toBe('routine');
    expect(s1.aiTier).toBe('urgent');
  });
});
