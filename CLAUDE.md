# Triage — Claude Code Context

## What this app is
A Devvit (Reddit Developer Platform) app that sorts the mod queue by severity.
Backend runs on Reddit's servers. Frontend is a Preact WebView.
SDK version: check package.json — currently @devvit/public-api ~0.12.x

---

## Confirmed Devvit API facts
These were verified against node_modules and live runtime. Do not guess alternatives.

**Mod queue fetch:**
```typescript
const listing = context.reddit.getModQueue({
  type: 'post',
  subreddit: subredditName,
  limit: 100,
});
for await (const post of listing) { ... }
```

**Redis expiration — takes a Date, not a number:**
```typescript
await context.redis.set(key, value, { expiration: new Date(Date.now() + 1800 * 1000) });
```

**WebView rendering — use useWebView hook, not ui.webView() or Devvit.createElement('webview'):**
```typescript
import { useWebView, useState } from '@devvit/public-api';

// IMPORTANT: gate mount() on a useState flag. Calling mount() unconditionally on every
// render causes an infinite loop: platform close → _invalidate() re-render → mount() → open.
// onUnmount fires before the re-render, so the flag is already false when render runs.
const [webViewOpen, setWebViewOpen] = useState(true);
const webView = useWebView({
  url: 'index.html',
  onMessage: async (msg, hook) => { ... },
  onUnmount: () => setWebViewOpen(false),
});
if (webViewOpen) { webView.mount(); }
return Devvit.createElement('vstack', { height: '100%', width: '100%', alignment: 'center middle' });
```

**Sending messages backend → frontend — use hook.postMessage inside onMessage:**
```typescript
onMessage: async (msg, hook) => {
  hook.postMessage({ type: 'QUEUE_DATA', ... });
}
```

**Sending messages frontend → backend — STATUS: UNVERIFIED**
`window.parent.postMessage(message, '*')` is currently used in `game/src/utils/messages.ts`.
This may be wrong for useWebView. If messages aren't reaching the backend, check
node_modules/@devvit/public-api for the correct WebView→backend postMessage pattern.
This is the current blocker as of May 9 2026.

**Custom post creation — requires preview, not text:**
```typescript
await reddit.submitPost({
  subredditName,
  title: 'Triage — Mod Queue Priority View',
  preview: Devvit.createElement(
    'vstack', { height: '100%', width: '100%', alignment: 'center middle' },
    Devvit.createElement('text', { size: 'large' }, 'Loading Triage...')
  ),
});
```
Using `text: ''` creates a regular Reddit post — the custom post renderer never fires.

**Context types:**
- Trigger handlers and scheduler jobs: use `TriggerContext` not `Context`
- `Context` requires `ui` which triggers don't have

**Devvit.configure — scheduler is NOT a valid field:**
```typescript
Devvit.configure({ redditAPI: true, redis: true }); // correct
Devvit.configure({ redditAPI: true, redis: true, scheduler: true }); // WRONG — breaks build
```

**Type imports that exist in this SDK version:**
```typescript
import { Devvit, TriggerContext, useWebView } from '@devvit/public-api';
import type { JSONValue } from '@devvit/public-api';
```
`ScheduledJobEvent` does NOT exist — do not import it.

---

## Build and deploy sequence
Always follow this exact order. Never upload without rebuilding first.

```powershell
# 1. Build frontend (required before every upload)
cd game
npm run build
cd ..

# 2. Type check
npx tsc --noEmit

# 3. Upload
npm run upload
```

Skipping step 1 uploads stale WebView assets. The runtime will run old frontend code.

---

## Project structure

```
triage-v5/
├── src/                        Devvit backend — TypeScript, runs on Reddit servers
│   ├── main.ts                 Entry point: menu items, triggers, custom post type
│   ├── scheduler.ts            Redis cache, queue refresh, crisis notification
│   ├── scorer.ts               Severity scoring — pure function, no Devvit deps
│   ├── keywords.ts             Keyword lists for urgent/review/routine tiers
│   ├── queue.ts                getModQueue wrapper + normalizePost
│   └── types.ts                Shared types — MUST stay in sync with messages.ts
├── game/                       Preact frontend — runs inside Devvit WebView
│   ├── index.html              Vite entry point — required for build
│   └── src/
│       ├── App.tsx             Root component, crisis detection, mobile layout
│       ├── main.tsx            Mounts Preact app
│       ├── components/         StatsBar, QueueColumn, QueueCard, SeverityBadge,
│       │                       CrisisBanner, EmptyState
│       └── utils/
│           └── messages.ts     WebView↔backend messaging — MUST stay in sync with types.ts
└── webroot/                    Built frontend output — NEVER edit manually
```

---

## Type sync rule
`src/types.ts` and `game/src/utils/messages.ts` define the same types independently
(frontend can't import from backend). If you change `ScoredQueueItem` or message
types in one file, make the identical change in the other file immediately.

---

## Do not touch
- `webroot/` — generated by Vite, overwritten on every build
- Do not add `scheduler: true` to `Devvit.configure()`
- Do not use `Context` type — use `TriggerContext`
- Do not use `ui.webView()` as a block factory — it's a message sender only
- Do not use `Devvit.createElement('webview', ...)` — not a valid intrinsic
- Do not use `expiration: number` in Redis set — use `expiration: new Date(...)`

---

## Settings capability

`Devvit.addSettings` is registered in `src/main.ts` after `Devvit.configure`.
Settings are read in `refreshQueue` via `context.settings.get<string>(name)` (wrapped
in try/catch — returns undefined if not yet configured, falls back to default keywords).

Settings names:
- `custom_urgent_keywords` — comma-separated, checked before default URGENT_KEYWORDS
- `custom_review_keywords` — comma-separated, checked before default REVIEW_KEYWORDS

`devvit.yaml` must include `settings` in capabilities (already added).

## Scheduler jobs

| Job name              | Cron          | Handler              |
|-----------------------|---------------|----------------------|
| `refresh_triage_queue`| `*/5 * * * *` | `refreshQueue`       |
| `weekly_digest`       | `0 9 * * 1`   | `sendWeeklyDigest`   |

Both are registered in `onAppInstalled`. `sendWeeklyDigest` is in `src/scheduler.ts`.
Weekly counters live at `triage:{sub}:weekly:{urgent|review|routine|total}` in Redis.
The digest is sent to `r/{subredditName}` via `sendPrivateMessage` then counters reset to 0.

---

## Current status (May 9 2026)
- Backend: fully working — getModQueue fetches correctly, Redis caches, crisis notification fires
- WebView: renders loading state — frontend is live
- Blocker: READY message from frontend not reaching backend onMessage handler
  - Suspect: window.parent.postMessage may be wrong for useWebView pattern
  - Next step: check node_modules/@devvit/public-api for correct frontend→backend postMessage API

## Subreddit
Playtest subreddit: r/triage_hackaton_dev
App identifier: triage-hackaton