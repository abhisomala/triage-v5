# Triage - Severity-Sorted Mod Queue for Reddit

> The mod queue treats a death threat and a repost identically. Triage doesn't.

Triage is a Devvit Web app that automatically scores and sorts every item in your mod queue by urgency - crises and threats surface first, routine spam sinks to the bottom. Mods approve or remove without ever leaving the tool. Actions are logged with a 2-hour undo window.

**Built for the Reddit Mod Tools Hackathon · May 2026**

---

## The Problem

Reddit's native mod queue is chronological. A post flagged for self-harm sits next to a repost. A doxxing attempt waits behind a spam report. Moderators - most of them unpaid volunteers - burn time triaging before they can even begin moderating.

For large subreddits, this isn't a minor inconvenience. It's a burnout driver. Mods miss critical content not because they're absent, but because the queue gives them no signal about what actually needs immediate attention.

---

## What Triage Does

Triage fetches your mod queue and scores every item using a rules-based severity engine. Items are sorted into three tiers and displayed in priority order:

| Tier | Color | Examples |
|------|-------|---------|
| **Urgent** | 🔴 Red | Threats, self-harm, doxxing, CSAM, any mod report |
| **Review** | 🟡 Yellow | Misinformation, impersonation, NSFW violations, rule breaks |
| **Routine** | ⚪ Grey | Spam, reposts, wrong flair |

**Within each tier**, items sort by age - the oldest urgent item appears first.

Mods see what matters most, immediately, without any manual sorting.

---

## Key Features

**Crisis detection** - If any queued item contains suicide or self-harm keywords, a red banner fires at the top of the screen. A modmail alert is sent automatically (rate-limited to once per 30 minutes to prevent alert fatigue).

**Inline moderation** - Approve or remove any item directly in Triage. No tab switching. Actions sync back to Reddit immediately.

**Action history with undo** - Every approve/remove action is logged in a persistent sidebar. Actions can be undone within 2 hours - critical when moderating fast under pressure.

**Custom keyword configuration** - Subreddit settings let mods define their own urgent and review trigger words without touching code. A politics subreddit and a gaming subreddit have different threat models.

**Auto-refresh** - Queue refreshes every 60 seconds automatically. Manual refresh available instantly.

**Real-time cache invalidation** - When a mod acts on a post in Reddit's native queue, a `ModAction` trigger removes it from Triage immediately. No stale items.

**Weekly digest** - Automatic modmail every Monday with queue stats: total items, tier breakdown, top removal reasons.

---

## Community Impact

**Who benefits most:** Any subreddit large enough to have a backlog. Based on Reddit's own data, subreddits over ~10k members routinely have mod queues in the dozens to hundreds. Triage is most valuable where queue volume is high and mod team capacity is limited.

**Concrete time savings:** A mod team reviewing 50 items per day currently has no signal about which 5 are critical. Triage surfaces those 5 immediately. In a subreddit dealing with mental health content, this isn't just a time savings - it's a safety improvement.

**Example communities that would benefit:**
- **r/mentalhealth** (1.1M members) - crisis keyword detection and instant modmail alerts directly address the hardest moderation problem: missing a post from someone in immediate danger
- **r/politics** (8M members) - high-volume queues with mixed threat severity; tier sorting would dramatically reduce the time mods spend finding actionable items
- **r/teenagers** (2.7M members) - combination of high volume, self-harm risk, and a largely volunteer mod team makes automated severity sorting immediately valuable

---

## Installation

1. Find **Triage** in the [Devvit App Directory](https://developers.reddit.com/apps)
2. Click **Add to Community** and select your subreddit
3. From your subreddit mod tools, click **⋯ → Open Triage**
4. (Optional) Configure custom keywords under Community Settings → App Settings → Triage

No API keys. No webhooks. No external dependencies. Triage uses only the Devvit platform.

---

## Configuration

| Setting | Description | Example |
|---------|-------------|---------|
| `custom_urgent_keywords` | Additional words that trigger Urgent classification | `overdose,slur,raid` |
| `custom_review_keywords` | Additional words that trigger Review classification | `debate,controversial` |
| `routine_as_urgent` | Promote default-routine reasons to Urgent | `spam,repost` |
| `urgent_as_routine` | Demote default-urgent reasons to Routine | `self-harm` |

---

## Architecture

Triage is built on **Devvit Web** - the current Devvit architecture using an Express server and a Preact frontend.

```
Preact Frontend (game/)
  ↓ fetch('/api/queue')
Express Server (src/server/)
  ↓ redis.get() or getModQueue()
Redis Cache
  ↑ refreshed every 5 min by scheduler
  ↑ invalidated instantly by ModAction trigger
Reddit API
```

**Entry points** (per `devvit.json`):
- `blocks` -> `src/main.ts` - triggers, scheduler, settings, mod menu
- `post` -> `dist/client/` - Preact frontend
- `server` -> `dist/server/index.cjs` - Express API server

**Scheduler jobs:**
- `refresh_triage_queue` - runs every 5 minutes, fetches mod queue, scores all items, writes to Redis
- `weekly_digest` - runs Monday 9am UTC, sends modmail stats report

**Triggers:**
- `AppInstall` - seeds cache, starts scheduler
- `ModAction` - removes actioned posts from cache instantly on approve/remove/spam

---

## Severity Scoring

Scoring is deterministic and transparent. Each item receives a base score by tier, modified by report count and age.

**Urgent triggers:** any mod report, threats, harassment, self-harm keywords, doxxing, CSAM, illegal content, custom urgent keywords

**Review triggers:** misinformation, impersonation, NSFW without consent, rule violation keywords, custom review keywords

**Routine:** everything else

Custom keywords (configured per subreddit) are evaluated before defaults, giving mods full control over their community's threat model.

---

## Development

```bash
npm install
cd game && npm install && cd ..
npm run build     # builds server + client
npm run upload    # uploads to Devvit
devvit logs r/your-test-subreddit
```

**Requirements:** Node 22+, Devvit CLI, Reddit moderator account

---

## Redis Key Schema

| Key | Purpose | TTL |
|-----|---------|-----|
| `triage:{sub}:queue` | Scored item cache | 30 min |
| `triage:{sub}:cachedAt` | Last refresh timestamp | — |
| `triage:{sub}:seen:{postId}` | Moderated post tracking | 2 hours |
| `triage:{sub}:crisis_notified` | Crisis alert rate limit | 30 min |
| `triage:{sub}:action:{timestamp}` | Action log record | 2 hours |
| `triage:{sub}:actionindex` | Action log index (last 20) | — |
| `triage:{sub}:weekly:{tier}` | Weekly stats counters | — |

---

## Project Status

- ✅ Built on Devvit Web (compliant with March 2026 deprecation requirements)
- ✅ Builds and deploys without errors
- ✅ Tested on r/triage_hackaton_dev
- ✅ Scheduler, triggers, Redis cache, crisis detection all verified
- ✅ Action log with undo working end-to-end