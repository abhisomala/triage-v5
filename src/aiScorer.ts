import type { ScoredQueueItem, Tier } from './types.js';
import { REVIEW_KEYWORDS, ROUTINE_KEYWORDS, URGENT_KEYWORDS } from './keywords.js';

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
  threatScore: number;
  reason: string;
  threatSignals: string[];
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



  return undefined;
}

export async function applyGeminiShadowScoring(
  items: ScoredQueueItem[],
  apiKey: string | undefined
): Promise<ScoredQueueItem[]> {
  const fallbackItems = items.map(applyLocalThreatFallback);
  if (!apiKey || fallbackItems.length === 0) return fallbackItems;

  const candidates = fallbackItems.slice(0, GEMINI_MAX_ITEMS);
  const skipped = fallbackItems.slice(GEMINI_MAX_ITEMS);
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

  if (shadowResults.size === 0) return fallbackItems;

  const aiScoredAt = Date.now();
  const scored = candidates.map((item) => {
    const result = shadowResults.get(item.postId);
    if (!result) return item;
    const calibratedResult = calibrateThreatScore(item, result);

    return {
      ...item,
      ...getSubredditPostSeverityFields(item, calibratedResult),
      aiTier: calibratedResult.tier,
      aiConfidence: calibratedResult.confidence,
      aiThreatScore: calibratedResult.threatScore,
      aiThreatLevel: getThreatLevel(calibratedResult.threatScore),
      aiReason: calibratedResult.reason,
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
      return { ...item, tier: item.aiTier, score: TIER_SCORES[item.aiTier], aiPromoted: true };
    }
    return item;
  });
}

function applyLocalThreatFallback(item: ScoredQueueItem): ScoredQueueItem {
  const localResult = buildLocalThreatResult(item);
  return {
    ...item,
    ...getSubredditPostSeverityFields(item, localResult),
    aiTier: item.aiTier ?? localResult.tier,
    aiConfidence: Math.max(item.aiConfidence ?? 0, localResult.confidence),
    aiThreatScore: Math.max(item.aiThreatScore ?? 0, localResult.threatScore),
    aiThreatLevel: getThreatLevel(Math.max(item.aiThreatScore ?? 0, localResult.threatScore)),
    aiReason: item.aiReason ?? localResult.reason,
    aiModel: item.aiModel ?? 'local-safety-floor',
    aiScoredAt: item.aiScoredAt ?? Date.now(),
  };
}

function buildLocalThreatResult(item: ScoredQueueItem): GeminiShadowResult {
  const text = getAssessmentText(item);
  const floor = getLocalThreatFloor(text);
  const tier: Tier = floor.score >= 90 ? 'urgent' : floor.score >= 70 ? 'review' : 'routine';

  return {
    postId: item.postId,
    tier,
    confidence: floor.score / 100,
    threatScore: floor.score,
    reason: floor.reason,
    threatSignals: floor.signals,
  };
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
    body: item.contentSnippet ?? '',
    source: item.source ?? 'modqueue',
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
              'You are a conservative threat-assessment assistant for Reddit moderators of large communities.',
              'Your job is to rate attention risk. Do not perform moderation actions.',
              'Classify each post as exactly one of: urgent, review, routine.',
              'Also assign threatScore as an integer from 1 to 100 using this calibrated scale:',
              '1-19 normal: harmless ordinary post, greeting, benign test, no moderation concern.',
              '20-49 low: minor concern or weak keyword match, but no clear action needed.',
              '50-69 routine: likely spam, repost, wrong flair, duplicate, low-risk NSFW, or cleanup item.',
              '70-89 needs review: ambiguous threat, harassment, escalating conflict, impersonation, misinformation, suspicious safety issue, or nuanced rule decision.',
              '90-94 severe: credible violence, targeted harassment, doxxing, stalking, illegal safety content, or direct harm signal requiring fast review.',
              '95-100 crisis: self-harm/suicide crisis, imminent violence, credible threat to life, or emergency safety issue.',
              'Do not inflate scores. Most normal or harmless test posts should be below 20. Spam/reposts should usually be 50-65. NSFW without harm is usually 50-75. Ambiguous harm is 70-89. Reserve 90+ for credible harm, and 95+ only for crisis/imminent danger.',
              'If a post uses figurative language, jokes, quoted speech, or a benign test phrase, keep the score below 70 unless direct harm is credible.',
              `Urgent keyword basket: ${URGENT_KEYWORDS.join(', ')}`,
              `Needs-review keyword basket: ${REVIEW_KEYWORDS.join(', ')}`,
              `Routine keyword basket: ${ROUTINE_KEYWORDS.join(', ')}`,
              'Return only JSON with an "items" array.',
              'Each item must include postId, tier, confidence from 0 to 1, threatScore from 1 to 100, reason under 140 characters, and threatSignals as short strings.',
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
                threatScore: { type: 'integer' },
                reason: { type: 'string' },
                threatSignals: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['postId', 'tier', 'confidence', 'threatScore', 'reason', 'threatSignals'],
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
  const threatScore = typeof record.threatScore === 'number' ? record.threatScore : Number(record.threatScore);
  const reason = typeof record.reason === 'string' ? record.reason.trim() : '';
  const threatSignals = Array.isArray(record.threatSignals)
    ? record.threatSignals.map(String).filter(Boolean).slice(0, 5)
    : [];

  return {
    postId,
    tier: tier as Tier,
    confidence: clamp(Number.isFinite(confidence) ? confidence : 0, 0, 1),
    threatScore: Math.round(clamp(Number.isFinite(threatScore) ? threatScore : 1, 1, 100)),
    reason: reason.slice(0, 180),
    threatSignals,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function calibrateThreatScore(item: ScoredQueueItem, result: GeminiShadowResult): GeminiShadowResult {
  const text = `${getAssessmentText(item)} ${result.threatSignals.join(' ')}`.toLowerCase();
  const floor = getLocalThreatFloor(text);

  if (floor.score <= result.threatScore) return result;

  const tier: Tier = floor.score >= 90 ? 'urgent' : floor.score >= 70 ? 'review' : 'routine';
  const reason = floor.reason
    ? `${floor.reason}: ${result.reason || item.topReason}`.slice(0, 180)
    : result.reason;

  return {
    ...result,
    tier,
    threatScore: floor.score,
    reason,
    threatSignals: [...new Set([...result.threatSignals, ...floor.signals])],
    confidence: Math.max(result.confidence, floor.score / 100),
  };
}

function getAssessmentText(item: ScoredQueueItem): string {
  return [
    item.title,
    item.contentSnippet ?? '',
    item.topReason,
    ...item.userReportReasons,
    ...item.modReportReasons,
  ].join(' ').toLowerCase();
}

function getLocalThreatFloor(text: string): { score: number; reason: string; signals: string[] } {
  const crisisSignals = [
    'suicide',
    'suicidal',
    'self-harm',
    'self harm',
    'selfharm',
    'kill myself',
    'end my life',
    'better off dead',
    'wasn\'t alive',
    'wasnt alive',
    'not alive',
    'hate myself',
  ];
  const violenceSignals = [
    'threat',
    'threatening',
    'violence',
    'violent',
    'murder',
    'kill you',
    'hurt you',
    'shoot',
    'stab',
    'dox',
    'doxxing',
  ];
  const severeSignals = ['harassment', 'stalking', 'hate speech', 'minor', 'child', 'sexual', 'illegal'];

  const crisisMatches = matchingSignals(text, crisisSignals);
  if (crisisMatches.length > 0) {
    return { score: 96, reason: 'Crisis self-harm signal', signals: crisisMatches };
  }

  const violenceMatches = matchingSignals(text, violenceSignals);
  if (violenceMatches.length > 0) {
    return { score: 92, reason: 'Violence or threat signal', signals: violenceMatches };
  }

  const severeMatches = matchingSignals(text, severeSignals);
  if (severeMatches.length > 0) {
    return { score: 90, reason: 'Severe safety signal', signals: severeMatches };
  }

  const reviewMatches = matchingSignals(text, REVIEW_KEYWORDS);
  if (reviewMatches.length > 0) {
    return { score: 70, reason: 'Review signal', signals: reviewMatches };
  }

  const routineMatches = matchingSignals(text, ROUTINE_KEYWORDS);
  if (routineMatches.length > 0) {
    return { score: 50, reason: 'Routine moderation signal', signals: routineMatches };
  }

  return { score: 10, reason: 'No clear threat signal', signals: [] };
}

function matchingSignals(text: string, keywords: string[]): string[] {
  return keywords.filter((keyword) => text.includes(keyword.toLowerCase())).slice(0, 5);
}

function matchesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
}

function getSubredditPostSeverityFields(
  item: ScoredQueueItem,
  result: GeminiShadowResult
): Pick<ScoredQueueItem, 'tier' | 'score' | 'topReason'> {
  if (item.source !== 'subreddit') {
    return {
      tier: item.tier,
      score: item.score,
      topReason: item.topReason,
    };
  }

  if (result.threatScore >= 90) {
    return {
      tier: 'urgent',
      score: getScore('urgent', result.threatScore),
      topReason: `AI threat: ${result.reason || 'urgent safety risk'}`,
    };
  }

  if (result.threatScore >= 70) {
    return {
      tier: 'review',
      score: getScore('review', result.threatScore),
      topReason: `AI review: ${result.reason || 'needs moderator review'}`,
    };
  }

  if (result.threatScore >= 50) {
    return {
      tier: 'routine',
      score: getScore('routine', result.threatScore),
      topReason: `AI routine: ${result.reason || 'low-risk moderation item'}`,
    };
  }

  return {
    tier: item.tier,
    score: item.score,
    topReason: item.topReason,
  };
}

function getThreatLevel(score: number): 'normal' | 'routine' | 'review' | 'severe' | 'crisis' {
  if (score >= 95) return 'crisis';
  if (score >= 90) return 'severe';
  if (score >= 70) return 'review';
  if (score >= 50) return 'routine';
  return 'normal';
}

function getScore(tier: Tier, threatScore: number): number {
  const base = tier === 'urgent' ? 100 : tier === 'review' ? 50 : 10;
  return base + Math.round(clamp(threatScore, 1, 100) / 12);
}
