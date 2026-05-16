import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyGeminiShadowScoring, getGeminiApiKey } from '../aiScorer.js';
import type { ScoredQueueItem, Tier } from '../types.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeItem(id: string, tier: Tier = 'routine'): ScoredQueueItem {
  return {
    postId: id,
    title: `Post ${id}`,
    permalink: `https://reddit.com/r/test/${id}`,
    author: 'user',
    subredditName: 'test',
    tier,
    score: tier === 'urgent' ? 100 : tier === 'review' ? 50 : 10,
    userReportReasons: [],
    modReportReasons: [],
    topReason: 'test report',
    reportCount: 1,
    createdAt: Date.now(),
    cachedAt: Date.now(),
  };
}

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

function mockOkFetch(body: unknown): Response {
  return {
    ok: true,
    json: async () => body,
  } as unknown as Response;
}

function mockErrorFetch(status: number, text: string): Response {
  return {
    ok: false,
    status,
    text: async () => text,
  } as unknown as Response;
}

// ─── applyGeminiShadowScoring ─────────────────────────────────────────────────

describe('applyGeminiShadowScoring', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ── Skip conditions ───────────────────────────────────────────────────────

  it('no API key → returns items unchanged, fetch is never called', async () => {
    const items = [makeItem('p1', 'urgent')];
    const result = await applyGeminiShadowScoring(items, undefined);
    expect(result[0].tier).toBe('urgent');
    expect(result[0].aiModel).toBe('local-safety-floor');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('empty items array with a key → returns empty array, fetch is never called', async () => {
    const result = await applyGeminiShadowScoring([], 'my-key');
    expect(result).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // ── Valid AI response ─────────────────────────────────────────────────────

  it('valid JSON response → aiTier, aiConfidence, aiReason, aiModel, aiScoredAt set', async () => {
    const item = makeItem('p1', 'routine');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'p1', tier: 'urgent', confidence: 0.9, reason: 'Threat detected' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiTier).toBe('urgent');
    expect(result.aiConfidence).toBe(0.92);
    expect(result.aiReason).toContain('Threat detected');
    expect(result.aiModel).toBe('gemini-2.5-flash');
    expect(result.aiScoredAt).toBeTypeOf('number');
  });

  it('Gemini returns "urgent" for a routine threat post at 0.95 - aiTier is urgent and rule tier is unchanged', async () => {
    const item = makeItem('threat1', 'routine');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'threat1', tier: 'urgent', confidence: 0.95, reason: 'Explicit threat' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiTier).toBe('urgent');
    expect(result.tier).toBe('routine');
  });

  it('Gemini returns "urgent" for a routine post at low confidence (0.7) → aiTier set but no promotion', async () => {
    const item = makeItem('lowconf1', 'routine');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'lowconf1', tier: 'urgent', confidence: 0.7, reason: 'Uncertain signal' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiTier).toBe('urgent');
    expect(result.tier).toBe('routine'); // below 0.85 threshold → no promotion
  });

  it('Gemini returns "review" for a routine post at 0.9 confidence → promoted to review', async () => {
    const item = makeItem('reviewprom1', 'routine');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'reviewprom1', tier: 'review', confidence: 0.9, reason: 'Possible misinformation' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiTier).toBe('review');
    expect(result.tier).toBe('routine');
    expect(result.score).toBe(10);
  });

  it('Gemini returns "routine" for spam → aiTier is routine', async () => {
    const item = makeItem('spam1', 'review');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'spam1', tier: 'routine', confidence: 0.85, reason: 'Obvious spam' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiTier).toBe('routine');
    // Rule-based tier is NOT changed
    expect(result.tier).toBe('review');
  });

  // ── Error / fallback handling ─────────────────────────────────────────────

  it('fetch throws a network error → falls back gracefully, rule-based tier preserved, aiTier undefined', async () => {
    const item = makeItem('p1', 'urgent');
    fetchMock.mockRejectedValueOnce(new Error('Network error'));

    const result = await applyGeminiShadowScoring([item], 'key123');
    expect(result).toHaveLength(1);
    expect(result[0].tier).toBe('urgent');
    expect(result[0].aiModel).toBe('local-safety-floor');
  });

  it('Gemini HTTP error (non-ok response) → falls back gracefully, no crash', async () => {
    const item = makeItem('p1', 'urgent');
    fetchMock.mockResolvedValueOnce(mockErrorFetch(500, 'Internal Server Error'));

    const result = await applyGeminiShadowScoring([item], 'key123');
    expect(result[0].tier).toBe('urgent');
    expect(result[0].aiModel).toBe('local-safety-floor');
  });

  it('Gemini returns malformed JSON → falls back gracefully, no crash, rule-based score preserved', async () => {
    const item = makeItem('p1', 'urgent');
    // The response.json() succeeds but the embedded text value is not valid JSON,
    // so JSON.parse inside parseGeminiResponse throws — caught by the outer try/catch.
    fetchMock.mockResolvedValueOnce(
      mockOkFetch({
        candidates: [{ content: { parts: [{ text: 'not valid json {{{{' }] } }],
      }),
    );

    const result = await applyGeminiShadowScoring([item], 'key123');
    expect(result[0].tier).toBe('urgent');
    expect(result[0].aiModel).toBe('local-safety-floor');
  });

  it('Gemini returns valid JSON but missing "items" array → no AI fields set', async () => {
    const item = makeItem('p1', 'urgent');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ wrong: 'shape' }) }] } }],
      }),
    );

    const result = await applyGeminiShadowScoring([item], 'key123');
    expect(result[0].aiModel).toBe('local-safety-floor');
  });

  it('Gemini returns invalid tier value → that item is filtered out, no crash', async () => {
    const item = makeItem('p1', 'routine');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'p1', tier: 'NOTVALID', confidence: 0.9, reason: 'test' },
      ])),
    );

    const result = await applyGeminiShadowScoring([item], 'key123');
    expect(result[0].aiModel).toBe('local-safety-floor');
  });

  it('confidence is clamped to [0, 1]', async () => {
    const item = makeItem('p1', 'urgent');
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'p1', tier: 'urgent', confidence: 1.5, reason: 'test' },
      ])),
    );

    const [result] = await applyGeminiShadowScoring([item], 'key123');
    expect(result.aiConfidence).toBe(1);
  });

  // ── Batching behavior ─────────────────────────────────────────────────────

  it('batch of 25 items → exactly 1 fetch call, all 25 items receive AI fields', async () => {
    const items = Array.from({ length: 25 }, (_, i) => makeItem(`p${i}`));
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse(
        items.map((item) => ({ postId: item.postId, tier: 'routine', confidence: 0.8, reason: 'ok' })),
      )),
    );

    const result = await applyGeminiShadowScoring(items, 'key123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(25);
    expect(result.every((r) => r.aiTier === 'routine')).toBe(true);
  });

  it('batch of 26 items → 2 fetch calls (25 + 1 split), all 26 items returned', async () => {
    const items = Array.from({ length: 26 }, (_, i) => makeItem(`p${i}`));
    // First batch: items 0-24
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse(
        items.slice(0, 25).map((item) => ({
          postId: item.postId,
          tier: 'routine',
          confidence: 0.8,
          reason: 'batch1',
        })),
      )),
    );
    // Second batch: item 25
    fetchMock.mockResolvedValueOnce(
      mockOkFetch(makeGeminiResponse([
        { postId: 'p25', tier: 'review', confidence: 0.7, reason: 'batch2' },
      ])),
    );

    const result = await applyGeminiShadowScoring(items, 'key123');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(26);
    // Item 25 got its own tier from the second batch
    const last = result.find((r) => r.postId === 'p25');
    expect(last?.aiTier).toBe('review');
  });

  it('items beyond GEMINI_MAX_ITEMS (100) are returned un-AI-scored', async () => {
    // 101 items: only first 100 go through Gemini; item 101 is returned unchanged.
    const items = Array.from({ length: 101 }, (_, i) => makeItem(`p${i}`, 'urgent'));

    // Set up 4 fetch calls (batches of 25: 25×4=100)
    for (let i = 0; i < 4; i++) {
      const batchItems = items.slice(i * 25, i * 25 + 25);
      fetchMock.mockResolvedValueOnce(
        mockOkFetch(makeGeminiResponse(
          batchItems.map((item) => ({
            postId: item.postId,
            tier: 'urgent',
            confidence: 0.9,
            reason: 'test',
          })),
        )),
      );
    }

    const result = await applyGeminiShadowScoring(items, 'key123');
    expect(result).toHaveLength(101);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    // Last item (index 100) skipped AI scoring
    const skipped = result.find((r) => r.postId === 'p100');
    expect(skipped?.aiModel).toBe('local-safety-floor');
  });
});

// ─── getGeminiApiKey ──────────────────────────────────────────────────────────

describe('getGeminiApiKey', () => {
  it('returns undefined when neither setting exists', async () => {
    const settings = { get: vi.fn().mockResolvedValue(undefined) };
    const key = await getGeminiApiKey(settings);
    expect(key).toBeUndefined();
  });

  it('returns trimmed primary key when found', async () => {
    const settings = {
      get: vi.fn()
        .mockResolvedValueOnce('  my-key  ') // gemini-api-key
        .mockResolvedValue(undefined),
    };
    const key = await getGeminiApiKey(settings);
    expect(key).toBe('my-key');
  });

  it('falls back to legacy underscore key when primary is absent', async () => {
    const settings = {
      get: vi.fn()
        .mockResolvedValueOnce(undefined)   // gemini-api-key not found
        .mockResolvedValueOnce('legacy-key'), // gemini_api_key found
    };
    const key = await getGeminiApiKey(settings);
    expect(key).toBe('legacy-key');
  });

  it('returns undefined when primary key is blank/whitespace', async () => {
    const settings = {
      get: vi.fn()
        .mockResolvedValueOnce('   ')  // whitespace-only primary
        .mockResolvedValueOnce(undefined),
    };
    const key = await getGeminiApiKey(settings);
    expect(key).toBeUndefined();
  });

  it('settings.get throwing → falls back without crashing', async () => {
    const settings = {
      get: vi.fn().mockRejectedValue(new Error('settings unavailable')),
    };
    const key = await getGeminiApiKey(settings);
    expect(key).toBeUndefined();
  });
});
