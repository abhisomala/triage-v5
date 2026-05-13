# Triage — Mod Queue Priority Sorting

**Automatic severity triage for the Reddit mod queue.** Instead of treating all mod queue items equally, Triage scores and categorizes each item by urgency: crises first, review items second, routine flags last.

> The mod queue treats a death threat and a repost identically. Triage doesn't.

---

## Features

- **Severity scoring** — Posts automatically categorized as Urgent (crises, threats), Review (rule violations, misinformation), or Routine (spam, reposts)
- **Crisis detection** — Real-time alerts for suicide/self-harm keywords, sent to mod mailbox
- **Real-time cache invalidation** — When you moderate a post in Reddit's native queue, it's instantly removed from Triage
- **Custom keywords** — Configure your own urgent/review trigger words via app settings
- **Weekly digest** — Automatic modmail reports showing this week's queue stats
- **Responsive UI** — Mobile-friendly Preact frontend with live 60-second auto-refresh
- **Reddit API integration** — Uses the official Devvit Reddit API (no scraping)

---

## Installation (Moderators)

1. **Add to subreddit:** Visit the [Devvit app directory](https://developers.reddit.com/apps) (when available) or ask a mod with app permissions to install `triage-hackaton`
2. **Open from mod menu:** In your subreddit's mod tools, click the three-dot menu → **Open Triage**
3. **Configure keywords** (optional): Go to community settings → **App Settings** → **Triage** to add custom urgent/review keywords for your community
4. **That's it.** Triage will begin refreshing your mod queue every 5 minutes.

---

## Usage (Moderators)

- **Urgent (Red)** — Crisis alerts, threats, harassment, self-harm, doxxing. Act immediately.
- **Review (Yellow)** — Potential rule violations, misinformation, NSFW without consent. Check context.
- **Routine (Grey)** — Spam, reposts, wrong flair. Handle normally.

Click any item to jump to the post. Approve/remove directly in Triage or in Reddit's native queue — both are synced in real-time.

**Crisis banner:** If any item contains suicide/self-harm keywords, a red banner appears at the top. Triage sends a modmail alert (once per 30 minutes).

---

## Architecture (Developers)

Triage is a **Devvit Web** app (migrated May 12, 2026 from the deprecated `addCustomPostType`).

**Three entry points:**
- **`blocks`** → `src/main.ts` — Triggers, scheduler jobs, settings, mod menu item
- **`post`** → `game/src/App.tsx` — Preact frontend UI (built to `dist/client/`)
- **`server`** → `src/server/index.ts` — Express HTTP server (built to `dist/server/index.cjs`)

**Data flow:**
```
Frontend (Preact)
  ↓ fetch('/api/queue')
Express Server (Node.js)
  ↓ context.redis.get() or refreshQueue()
Redis Cache
  ↓ 5-min scheduler or ModAction trigger
Reddit API
  ↓ getModQueue(), approve(), remove()
```

- **No WebView messaging** — uses pure HTTP fetch
- **No postMessage** — all communication is REST
- **Navigation** — uses `navigateTo()` from `@devvit/web/client`

---

## Development Setup

**Requirements:** Node 22+, npm, Reddit account, test subreddit you moderate.

```bash
# Install CLI
npm install -g devvit

# Authenticate
devvit login

# Install dependencies
npm install
cd game && npm install && cd ..

# Verify build
npm run build
```

---

## Build & Deploy

```bash
# Build both server (Vite SSR) and client (Vite)
npm run build

# Or individually:
npm run build:server   # → dist/server/index.cjs
npm run build:client   # → dist/client/

# Upload to Reddit (requires build)
npm run upload

# Type checking
npm run typecheck
cd game && npm run typecheck
```

The build output goes to `dist/`, which is served by Devvit Web.

---

## Settings & Customization

Moderators can configure Triage via subreddit settings:

| Setting | Type | Default | Purpose |
|---------|------|---------|---------|
| `custom_urgent_keywords` | CSV | (none) | Add your own urgent triggers (e.g., `overdose,slur,raid`) |
| `custom_review_keywords` | CSV | (none) | Add your own review triggers (e.g., `debate,controversial`) |
| `routine_as_urgent` | CSV | (none) | Promote default-routine removal reasons to urgent |
| `urgent_as_routine` | CSV | (none) | Demote default-urgent removal reasons to routine |

Settings are read by the scheduler every 5 minutes.

---

## Scheduler Jobs

| Job | Frequency | Action |
|-----|-----------|--------|
| `refresh_triage_queue` | Every 5 minutes | Fetch mod queue, score all items, update Redis cache |
| `weekly_digest` | Monday 9am UTC | Send modmail with this week's queue stats, reset counters |

---

## File Structure

```
src/
├── main.ts              Triggers, menu items, scheduler registration, settings
├── scheduler.ts         Queue refresh, Redis cache, crisis detection, weekly digest
├── scorer.ts            Severity scoring logic (pure function)
├── keywords.ts          Default keyword lists for each tier
├── queue.ts             Mod queue fetch + post normalization
├── types.ts             Shared types (ScoredQueueItem, etc.)
└── server/
    ├── index.ts         Express server: GET /api/queue, POST /api/moderate
    └── vite.config.ts   SSR build config

game/
├── src/
│   ├── App.tsx          Root component, crisis detection, layout
│   ├── main.tsx         Preact entry point
│   ├── components/
│   │   ├── StatsBar.tsx       Queue stats, live timestamp
│   │   ├── QueueColumn.tsx    Column layout for tier
│   │   ├── QueueCard.tsx      Individual item card with actions
│   │   ├── SeverityBadge.tsx  Color badge + tier label
│   │   ├── CrisisBanner.tsx   Red crisis alert (dismissable)
│   │   └── EmptyState.tsx     Loading, error, empty states
│   └── utils/
│       ├── messages.ts        fetchQueue(), moderatePost(), navigateToUrl()
│       └── theme.ts           Theming utilities
├── vite.config.ts       Vite config for frontend build
└── index.html           HTML entry point

dist/                   Built output (generated, do not commit)
├── client/              Built frontend (served by Devvit Web)
└── server/index.cjs     Built Express server
```

---

## Severity Tiers Reference

| Tier | Score | Color | Triggers |
|------|-------|-------|----------|
| Urgent | 100 | Red | Any mod report, threats, harassment, suicide/self-harm, doxxing, CSAM, illegal content, custom urgent keywords |
| Review | 50 | Yellow | Misinformation, impersonation, inappropriate content, NSFW without consent, rule violations, custom review keywords |
| Routine | 10 | Grey | Spam, reposts, wrong flair, and everything else not matching the above |

**Crisis keywords (triggers modmail alert):** `suicide`, `suicidal`, `self-harm`, `self harm`, `selfharm`

---

## Important Notes for Developers

**Type sync rule:** `src/types.ts` and `game/src/utils/messages.ts` define `ScoredQueueItem` independently (frontend can't import from backend). **If you change the type in one file, update it identically in the other immediately.**

**Redis keys:**
- `triage:{subredditName}:queue` — cached scored items (30 min TTL)
- `triage:{subredditName}:meta` — last refresh timestamp
- `triage:{subredditName}:seen:{postId}` — tracks moderated posts (2 hour TTL)
- `triage:{subredditName}:crisis_notified` — crisis alert rate-limit (30 min TTL)
- `triage:{subredditName}:weekly:{urgent|review|routine|total}` — weekly stats counters

**Context types:**
- Triggers/scheduler: use `TriggerContext` from `@devvit/public-api`
- Server routes: import `context` from `@devvit/web/server`, cast to `TriggerContext`

**Do NOT:**
- Add `scheduler: true` to `Devvit.configure()` (breaks build)
- Use deprecated `useWebView`, `addCustomPostType`, `JSONValue` imports
- Set Redis expiration as a number — must be `new Date(...)`

---

## Troubleshooting

**Queue not loading:**
- Check that the scheduler job `refresh_triage_queue` ran (check Reddit app logs)
- Verify mod queue has items (`context.reddit.getModQueue()`)
- Ensure Redis cache key exists: `triage:{subredditName}:queue`

**Types don't match between frontend and backend:**
- See "Type sync rule" above — this is a common issue after changes

**Build fails:**
- Run `npm run typecheck` to find TypeScript errors
- Clear `node_modules/` and reinstall if types are stale: `rm -r node_modules && npm install`

**App not appearing in mod menu:**
- Confirm you have moderator permissions on the test subreddit
- Verify `devvit.json` has correct entry points

---

## Testing

Test on **r/triage_hackaton_dev** or your own private test subreddit.

1. Create 5+ items in mod queue (use reports, flagged content, etc.)
2. Open Triage from mod menu
3. Verify items are sorted by tier (red first, yellow second, grey last)
4. Click an item to navigate to the post
5. Moderate it in Reddit's native queue
6. Return to Triage, click Refresh — item should disappear

---

## Project Status

- ✅ **Migrated to Devvit Web** (May 12, 2026) — Express server + fetch-based architecture
- ✅ **Builds without errors or warnings**
- ✅ **Ready for production testing** on r/triage_hackaton_dev

---

## License

This app was submitted to the Devvit App Jam. Refer to Reddit's Terms of Service and Devvit policies.
