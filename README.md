# Triage

**Automatic severity triage for the Reddit mod queue.**

> The mod queue treats a death threat and a repost identically. Triage doesn't.

---

## Setup

**Requirements:** Node 22+, Reddit account, test subreddit you moderate.

```bash
npm install -g devvit
devvit login
npm install
cd game && npm install && cd ..
cd game && npm run build && cd ..
npm run upload
npm run dev
```

Update `package.json` dev script with your subreddit name before running.

---

## Demo checklist

1. Install on test subreddit
2. Three-dot menu → **Seed Triage Demo Data**
3. Wait 10 seconds
4. Open Triage — 5 items across all tiers, crisis banner visible at top
5. Approve one item from Reddit's native queue in another tab
6. Switch back, hit Refresh — item gone, real-time cache invalidation confirmed

---

## Day 3 verification

`queue.ts` uses `context.reddit.getReportedContent()`. Verify the method name exists:

```typescript
// Add temporarily to onAppInstalled:
console.log(JSON.stringify(Object.keys(context.reddit)));
```

To confirm field names on the Post object:
```typescript
const listing = await (context.reddit as any).getReportedContent({
  subredditName: 'yoursubreddit', type: 'links', limit: 1,
});
for await (const post of listing) {
  console.log(JSON.stringify(post, null, 2));
  break;
}
```

Look for `userReportReasons` or `user_reports`. Update `normalizePost()` in `queue.ts` if field names differ.

---

## Severity tiers

| Tier | Score | Badge | Left border | Triggers |
|------|-------|-------|-------------|----------|
| Urgent | 100 | Red | Red | Any mod report, threat, suicide, harassment, doxxing, CSAM, illegal |
| Review | 50 | Yellow | Orange | Misinformation, impersonation, inappropriate, NSFW, rule violation |
| Routine | 10 | Grey | None | Spam, repost, wrong flair, everything else |

Crisis banner and modmail: suicide, suicidal, self-harm, self harm, selfharm only.

---

## File structure

```
triage/
├── src/
│   ├── main.ts        Triggers, menu items, WebView host, scheduler
│   ├── scheduler.ts   Redis cache, refresh, crisis notification, seen keys
│   ├── scorer.ts      Scoring logic
│   ├── keywords.ts    Keyword lists
│   ├── queue.ts       Mod queue fetch — verify getReportedContent on Day 3
│   └── types.ts       Shared types including lastSeenAt
├── game/src/
│   ├── App.tsx        Root, mobile layout, crisis detection
│   ├── components/
│   │   ├── StatsBar.tsx       Human-language stats, live timestamp
│   │   ├── QueueColumn.tsx    Responsive column
│   │   ├── QueueCard.tsx      Card with hover, border, seen indicator
│   │   ├── SeverityBadge.tsx  Badge with tooltip
│   │   ├── CrisisBanner.tsx   Dismissable crisis alert
│   │   └── EmptyState.tsx     Loading/error/empty states
│   └── utils/messages.ts      Typed messaging
└── webroot/           Built frontend (cd game && npm run build)
```
