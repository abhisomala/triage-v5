// Keyword lists for severity classification.
// Matched case-insensitively against userReportReasons and modReportReasons strings.
// Order within each tier does not matter — first tier match wins.

export const URGENT_KEYWORDS: string[] = [
  // Violence and threats
  'threat',
  'threatening',
  'violence',
  'violent',
  'kill',
  'murder',
  'harm',
  // Self-harm and crisis
  'self-harm',
  'self harm',
  'suicide',
  'suicidal',
  'crisis',
  // Harassment
  'harassment',
  'harassing',
  'stalking',
  'doxxing',
  'dox',
  // Hate
  'hate speech',
  'hate crime',
  'slur',
  // Sexual and child safety
  'csam',
  'minor',
  'child',
  'sexual',
  'explicit',
  // Illegal activity
  'illegal',
  'illicit',
  'fraud',
  'scam',
  // Coordinated abuse
  'ban evasion',
  'ban evading',
  'spam attack',
  'brigading',
];

export const REVIEW_KEYWORDS: string[] = [
  'misinformation',
  'misleading',
  'false information',
  'impersonation',
  'impersonating',
  'inappropriate',
  'offensive',
  'abusive',
  'bullying',
  'nsfw',
  'not safe for work',
  'rule',
  'breaks rules',
  'violates',
  'off-topic',
  'off topic',
  'medical advice',
  'legal advice',
];

// Everything else defaults to routine (score 10) — spam, repost, wrong flair, etc.
// No keyword list needed for routine — it's the fallback tier.
