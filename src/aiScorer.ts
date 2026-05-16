import type { ScoredQueueItem, Tier } from './types.js';

const GEMINI_API_KEY_SETTING = 'gemini-api-key';
const LEGACY_GEMINI_API_KEY_SETTING = 'gemini_api_key';
const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const GEMINI_BATCH_SIZE = 25;
const GEMINI_MAX_ITEMS = 100;
const GEMINI_TIMEOUT_MS = 9000;

type SettingsLike = {
  get<T = string | undefined>(name: string): Promise<T | undefined>;
};

interface GeminiShadowResult {
  postId: string;
  tier: Tier;
  confidence: number;
  reason: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

const VALID_TIERS: Tier[] = ['urgent', 'review', 'routine'];

export async function getGeminiApiKey(settings: SettingsLike): Promise<string | undefined> {
  try {
    const apiKey = await settings.get<string>(GEMINI_API_KEY_SETTING);
    if (apiKey?.trim()) return apiKey.trim();
  } catch (err) {
    console.warn(`[triage] Could not read ${GEMINI_API_KEY_SETTING}:`, err);
  }

  try {
    const legacyApiKey = await settings.get<string>(LEGACY_GEMINI_API_KEY_SETTING);
    if (legacyApiKey?.trim()) return legacyApiKey.trim();
  } catch {
    // Older local setups used an underscore key; ignore if it is not configured.
  }

  return undefined;
}

export async function applyGeminiShadowScoring(
  items: ScoredQueueItem[],
  apiKey: string | undefined
): Promise<ScoredQueueItem[]> {
  if (!apiKey || items.length === 0) return items;

  const candidates = items.slice(0, GEMINI_MAX_ITEMS);
  const skipped = items.slice(GEMINI_MAX_ITEMS);
  const shadowResults = new Map<string, GeminiShadowResult>();

  for (let start = 0; start < candidates.length; start += GEMINI_BATCH_SIZE) {
    const batch = candidates.slice(start, start + GEMINI_BATCH_SIZE);
    try {
      const results = await scoreBatchWithGemini(batch, apiKey);
      for (const result of results) {
        shadowResults.set(result.postId, result);
      }
    } catch (err) {
      console.error('[triage] Gemini shadow scoring batch failed:', err);
    }
  }

  if (shadowResults.size === 0) return items;

  const aiScoredAt = Date.now();
  const scored = candidates.map((item) => {
    const result = shadowResults.get(item.postId);
    if (!result) return item;

    return {
      ...item,
      aiTier: result.tier,
      aiConfidence: result.confidence,
      aiReason: result.reason,
      aiModel: GEMINI_MODEL,
      aiScoredAt,
    };
  });

  return promoteByAiConfidence([...scored, ...skipped]);
}

const AI_PROMOTE_THRESHOLD = 0.85;
const TIER_SCORES: Record<string, number> = { urgent: 100, review: 50, routine: 10 };

function promoteByAiConfidence(items: ScoredQueueItem[]): ScoredQueueItem[] {
  return items.map((item) => {
    if (item.tier !== 'routine') return item;
    if (!item.aiTier || typeof item.aiConfidence !== 'number') return item;
    if (item.aiConfidence < AI_PROMOTE_THRESHOLD) return item;
    if (item.aiTier === 'urgent' || item.aiTier === 'review') {
      return { ...item, tier: item.aiTier, score: TIER_SCORES[item.aiTier] };
    }
    return item;
  });
}

async function scoreBatchWithGemini(
  items: ScoredQueueItem[],
  apiKey: string
): Promise<GeminiShadowResult[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(buildGeminiRequest(items)),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Gemini returned ${response.status}: ${body.slice(0, 300)}`);
    }

    const data = (await response.json()) as GeminiResponse;
    return parseGeminiResponse(data);
  } finally {
    clearTimeout(timeout);
  }
}

function buildGeminiRequest(items: ScoredQueueItem[]) {
  const posts = items.map((item) => ({
    postId: item.postId,
    title: item.title,
    reportCount: item.reportCount,
    userReportReasons: item.userReportReasons,
    modReportReasons: item.modReportReasons,
    existingRuleTier: item.tier,
    existingRuleReason: item.topReason,
    minutesInQueue: Math.max(0, Math.round((Date.now() - item.createdAt) / 60000)),
  }));

  return {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: [
              'You are helping Reddit moderators triage reported posts in shadow mode.',
              'Classify each post as exactly one of: urgent, review, routine.',
              'Urgent means direct threats, self-harm or suicide, doxxing, illegal content, severe harassment, or clear imminent harm.',
              'Review means a moderator should decide soon, such as misinformation, impersonation, NSFW/rule nuance, or escalating conflict.',
              'Routine means spam, reposts, wrong flair, low-priority reports, or ordinary removals.',
              'Return only JSON with an "items" array. Do not perform moderation actions.',
              'Each item must include postId, tier, confidence from 0 to 1, and a short reason under 140 characters.',
              `Posts: ${JSON.stringify(posts)}`,
            ].join('\n'),
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                postId: { type: 'string' },
                tier: {
                  type: 'string',
                  enum: VALID_TIERS,
                },
                confidence: { type: 'number' },
                reason: { type: 'string' },
              },
              required: ['postId', 'tier', 'confidence', 'reason'],
            },
          },
        },
        required: ['items'],
      },
    },
  };
}

function parseGeminiResponse(data: GeminiResponse): GeminiShadowResult[] {
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim();
  if (!text) return [];

  const parsed = JSON.parse(text) as { items?: unknown };
  if (!Array.isArray(parsed.items)) return [];

  return parsed.items
    .map(normalizeShadowResult)
    .filter((item): item is GeminiShadowResult => item !== null);
}

function normalizeShadowResult(value: unknown): GeminiShadowResult | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const postId = typeof record.postId === 'string' ? record.postId : '';
  const tier = typeof record.tier === 'string' ? record.tier.toLowerCase() : '';
  if (!postId || !VALID_TIERS.includes(tier as Tier)) return null;

  const confidence = typeof record.confidence === 'number' ? record.confidence : Number(record.confidence);
  const reason = typeof record.reason === 'string' ? record.reason.trim() : '';

  return {
    postId,
    tier: tier as Tier,
    confidence: clamp(Number.isFinite(confidence) ? confidence : 0, 0, 1),
    reason: reason.slice(0, 180),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
