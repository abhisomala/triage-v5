// Keyword lists for severity classification.
// Matched case-insensitively against userReportReasons and modReportReasons strings.
// Strings are plain lowercase words as returned by the Reddit API.

export const URGENT_KEYWORDS: string[] = [
  // Reddit native report categories
  'self-harm',
  'harassment',
  'threat',
  'threatening',
  'violence',
  'violent',
  // Hate and illegal
  'illegal',
  'hate speech',
  'hate crime',
  'slur',
  // Child safety
  'csam',
  'minor',
  'child',
  'sexual',
  // Coordinated abuse
  'doxxing',
  'dox',
  'ban evasion',
  'ban evading',
  'brigading',
  // Crisis
  'suicide',
  'suicidal',
  'crisis',
  'kill',
  'murder',
];

export const REVIEW_KEYWORDS: string[] = [
  // Reddit native report categories
  'misinformation',
  'misleading',
  'false information',
  'impersonation',
  'impersonating',
  'inappropriate',
  'nsfw',
  'not safe for work',
  'abusive',
  'off-topic',
  'off topic',
  // Other moderation concerns
  'bullying',
  'offensive',
  'medical advice',
  'legal advice',
  'violates',
  'breaks rules',
  'rule',
];

// Everything else (spam, repost, wrong flair, etc.) defaults to routine.
// No keyword list needed — routine is the fallback tier.
