# Contributing to Triage

Thanks for contributing to Triage! This guide will help you get set up, understand the codebase, and make safe, effective changes.

---

## Getting Started

### Prerequisites
- Node 22+
- npm 10+
- Reddit moderator account (for testing)
- Test subreddit (use r/triage_hackaton_dev or create your own)

### Installation

```bash
# Clone and navigate
git clone https://github.com/your-org/triage.git
cd triage

# Install dependencies
npm install
cd game && npm install && cd ..

# Verify build
npm run build

# Check types
npm run typecheck
cd game && npm run typecheck
```

If the build succeeds and `dist/` is populated, you're ready.

---

## Project Structure

### Backend (`src/`)

- **`main.ts`** - Entry point: triggers, scheduler jobs, app settings, mod menu item
- **`scheduler.ts`** - Queue refresh logic, cache management, crisis detection, weekly digest
- **`scorer.ts`** - Severity scoring (pure function, no Devvit dependencies)
- **`keywords.ts`** - Default keyword lists for Urgent/Review/Routine tiers
- **`queue.ts`** - Reddit API wrapper: `getModQueue()`, post normalization
- **`types.ts`** - Shared types (especially `ScoredQueueItem` - see Type Sync below)
- **`server/`**
  - **`index.ts`** - Express server with routes: GET `/api/queue`, POST `/api/moderate`
  - **`vite.config.ts`** - SSR build config (Node 22, CJS output)

### Frontend (`game/src/`)

- **`App.tsx`** - Root component, crisis banner logic, 60-second refresh loop
- **`main.tsx`** - Preact entry point
- **`components/`**
  - `StatsBar.tsx` - Queue stats, live timestamp
  - `QueueColumn.tsx` - Column layout for each tier
  - `QueueCard.tsx` - Individual item with approve/remove actions
  - `SeverityBadge.tsx` - Color badge + tier label
  - `CrisisBanner.tsx` - Red crisis alert (dismissable)
  - `EmptyState.tsx` - Loading/error/empty states
- **`utils/`**
  - `messages.ts` - `fetchQueue()`, `moderatePost()`, `navigateToUrl()` (fetch wrappers)
  - `theme.ts` - Theming utilities

### Build Output (`dist/`)

- `dist/server/index.cjs` - Built Express server (generated from `src/server/index.ts`)
- `dist/client/` - Built Preact frontend (generated from `game/src/`)

---

## 🚨 Type Sync Rule (Critical!)

**`src/types.ts` and `game/src/utils/messages.ts` define `ScoredQueueItem` independently.**

Why? The frontend can't import from the backend at build time.

**If you change the `ScoredQueueItem` type (or any message interface) in one file, you MUST update it identically in the other file immediately.**

### Verify Sync

```bash
# Open both files and search for ScoredQueueItem
# They should be identical
grep -n "ScoredQueueItem" src/types.ts
grep -n "ScoredQueueItem" game/src/utils/messages.ts
```

Mismatched types will cause runtime errors on the frontend or type errors in the backend. This is the most common mistake.

---

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
# or
git checkout -b fix/your-bug-fix
```

### 2. Make Your Changes

Edit files, save. If you touch types, sync them (see above).

### 3. Run Type Checking

```bash
# Backend
npm run typecheck

# Frontend
cd game && npm run typecheck && cd ..
```

Fix any errors before proceeding.

### 4. Build

```bash
npm run build
```

If it succeeds, both `dist/server/index.cjs` and `dist/client/` are ready.

### 5. Test Locally

```bash
# On r/triage_hackaton_dev or your test subreddit
npm run upload

# Monitor logs
devvit logs r/triage_hackaton_dev
```

Follow the manual testing checklist below.

### 6. Commit

```bash
git add .
git commit -m "feat: add crisis keyword config"
# or
git commit -m "fix: handle missing userReportReasons"
```

Use conventional commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, etc.

### 7. Push & Open PR

```bash
git push origin feature/your-feature-name
```

Open a PR with:
- **Title:** Descriptive and concise
- **Description:** Why, what, any testing done
- **Checklist:**
  - [ ] Types synced (if applicable)
  - [ ] `npm run typecheck` passes
  - [ ] `npm run build` succeeds
  - [ ] Tested on r/triage_hackaton_dev
  - [ ] No console warnings/errors

---

## Common Tasks

### Add a New Scheduler Job

1. Define in `src/main.ts`:
```typescript
Devvit.addSchedulerJob({
  name: 'my_job',
  onRun: async (_event, context) => {
    // Your logic here
    console.log('[triage] my_job ran');
  },
});
```

2. Register in `AppInstall` trigger:
```typescript
await context.scheduler.runJob({
  name: 'my_job',
  cron: '*/10 * * * *', // Every 10 minutes
});
```

### Add App Settings

1. Define in `src/main.ts`:
```typescript
Devvit.addSettings([
  {
    name: 'my_setting',
    label: 'My Setting',
    helpText: 'What this does',
    type: 'string',
    defaultValue: 'default_value',
  },
]);
```

2. Read in scheduler/trigger:
```typescript
const value = await context.settings.get<string>('my_setting');
if (value) {
  // Use it
}
```

### Add a New Trigger

1. Define in `src/main.ts`:
```typescript
Devvit.addTrigger({
  event: 'PostCreate',
  onEvent: async (event, context: TriggerContext) => {
    console.log(`[triage] New post: ${event.post?.id}`);
    // Your logic
  },
});
```

2. Test by triggering the event naturally (or upload and manually test).

### Add a Custom Scoring Modifier

1. Edit `src/scorer.ts`:
```typescript
export function scoreQueueItem(item: QueueItem, customKeywords?: CustomKeywords): number {
  let score = 10; // Base routine
  
  // Your new logic
  if (item.topReason.includes('CUSTOM_KEYWORD')) {
    score = 100; // Urgent
  }
  
  return score;
}
```

2. Update type in both `src/types.ts` and `game/src/utils/messages.ts` if adding fields.

### Add a New API Endpoint

1. Edit `src/server/index.ts`:
```typescript
router.post('/api/my-action', async (req, res): Promise<void> => {
  try {
    const ctx = context as unknown as TriggerContext;
    const { data } = req.body;
    // Your logic
    res.json({ success: true });
  } catch (err) {
    console.error('[triage] /api/my-action error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});
```

2. Call from frontend in `game/src/utils/messages.ts`:
```typescript
export async function myAction(data: any) {
  const res = await fetch('/api/my-action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  return res.json();
}
```

---

## Code Style & Conventions

### Naming

- **Redis keys:** `triage:{subredditName}:description`
  - Examples: `triage:r_test:queue`, `triage:r_test:seen:abc123`
- **Console logs:** Prefix with `[triage]`
  - Example: `console.log('[triage] Cache refreshed')`
- **Functions:** camelCase
- **Constants:** UPPER_SNAKE_CASE (for keyword lists)

### Error Handling

Always wrap Devvit API calls in try/catch:

```typescript
try {
  const subreddit = await context.reddit.getCurrentSubreddit();
} catch (err) {
  console.error('[triage] Failed to get subreddit:', err);
  // Handle gracefully
}
```

### Comments

Use JSDoc for public functions:

```typescript
/**
 * Scores a queued item by severity.
 * @param item The queue item to score
 * @param customKeywords Optional custom keyword config
 * @returns Severity score (10-100)
 */
export function scoreQueueItem(item: QueueItem, customKeywords?: CustomKeywords): number {
  // ...
}
```

### Imports

- Group imports: standard library, npm packages, local files
- Use absolute paths with `.js` extension for ES modules in the backend

```typescript
import { Devvit, TriggerContext } from '@devvit/public-api';
import express from 'express';
import { scoreQueueItem } from './scorer.js';
```

---

## Testing Locally

### Build & Upload

```bash
npm run build    # Compiles everything
npm run upload   # Deploys to Devvit (requires npm run build first)
```

### Manual Checklist

After uploading, test on r/triage_hackaton_dev:

1. **Queue loads**
   - Open Triage from mod menu
   - Queue displays items in 3 tiers
   - Crisis banner appears (red) if crisis keywords present

2. **Moderation works**
   - Approve an item in Triage
   - Verify it disappears from Triage
   - Verify it's approved in Reddit's native queue

3. **Logs are clean**
   - Run `devvit logs r/triage_hackaton_dev`
   - No red error messages
   - Check for `[triage]` prefixed logs

4. **Cache invalidation**
   - Approve a post in Reddit's native queue (not via Triage)
   - Switch to Triage
   - Click Refresh
   - Item disappears from Triage

### Check Redis Cache

```bash
# List all keys
devvit redis ls

# Get a specific key
devvit redis get triage:r_triage_hackaton_dev:queue
```

---

## Git & PR Workflow

### Branch Naming

- `feature/short-description` - New feature
- `fix/short-description` - Bug fix
- `docs/short-description` - Documentation only
- `refactor/short-description` - Code cleanup (no logic change)

### Commit Messages

Use conventional commits:

```
feat: add custom keyword configuration
fix: handle missing mod reports gracefully
docs: update contributing guide
refactor: extract scoring logic to pure function
test: add unit tests for scorer
```

### PR Checklist

Before requesting review:

- [ ] Branch created from `main`
- [ ] Type sync verified (if applicable)
- [ ] `npm run typecheck` passes
- [ ] `npm run build` succeeds
- [ ] Tested on test subreddit
- [ ] No console errors
- [ ] Commit messages are clear
- [ ] PR description explains the why & what

---

## Debugging Tips

### TypeScript Errors

```bash
npm run typecheck
cd game && npm run typecheck
```

Common issues:
- Types not synced between `src/types.ts` and `game/src/utils/messages.ts`
- Missing type imports
- `Context` vs `TriggerContext` confusion

### Build Failures

```bash
# Clear cache
rm -rf node_modules dist
npm install
cd game && npm install && cd ..
npm run build
```

Common issues:
- Stale types in node_modules
- `@devvit/web` not installed
- Vite config issues

### Runtime Errors

Check logs:

```bash
devvit logs r/your-subreddit
```

Look for:
- Redis key not found (cache expired or not set)
- Context is null (server route called outside context)
- Mod action failed (permission issue or API change)

### Cache Issues

Inspect cache:

```bash
devvit redis get triage:r_your_subreddit:queue
```

If empty or stale:
- Scheduler job may not have run yet (check logs)
- Cache TTL may have expired
- Manually trigger refresh via `/api/queue`

### ModAction Trigger Not Firing

The `ModAction` trigger removes items from cache when you approve/remove/spam. If items persist:
- Trigger may not be registered (check logs during `AppInstall`)
- Post ID format may be wrong (ensure `t3_` prefix)

---

## Key APIs & Patterns

### Context Types

- **Triggers/Scheduler:** Use `TriggerContext` from `@devvit/public-api`
- **Server routes:** Cast `context as unknown as TriggerContext` from `@devvit/web/server`

```typescript
import type { TriggerContext } from '@devvit/public-api';

// In route handler
const ctx = context as unknown as TriggerContext;
const subreddit = await ctx.reddit.getCurrentSubreddit();
```

### Redis Key Patterns

All keys prefixed with `triage:{subredditName}:`:

| Key | Purpose | TTL |
|-----|---------|-----|
| `queue` | Scored items (JSON array) | 30 min |
| `meta` | Last refresh timestamp | - |
| `seen:{postId}` | Tracks moderated posts | 2 hours |
| `crisis_notified` | Rate limit for crisis alerts | 30 min |
| `weekly:{tier}` | Weekly stats counters | - |

### Mod Queue Fetch

```typescript
const listing = context.reddit.getModQueue({
  type: 'post',
  subreddit: subredditName,
  limit: 100,
});

for await (const post of listing) {
  // Process post
}
```

### Crisis Detection

```typescript
const CRISIS_KEYWORDS = ['suicide', 'suicidal', 'self-harm', 'self harm', 'selfharm'];

function hasCrisisKeyword(item: ScoredQueueItem): boolean {
  const allReasons = [
    ...item.userReportReasons,
    ...item.modReportReasons,
    item.topReason,
  ].map((r) => r.toLowerCase());

  return CRISIS_KEYWORDS.some((keyword) =>
    allReasons.some((reason) => reason.includes(keyword))
  );
}
```

### Scheduler Job Execution

```typescript
// Register in AppInstall
await context.scheduler.runJob({
  name: 'refresh_triage_queue',
  cron: '*/5 * * * *', // Every 5 minutes
});

// Handler
Devvit.addSchedulerJob({
  name: 'refresh_triage_queue',
  onRun: async (_event, context) => {
    await refreshQueue(context);
  },
});
```

---

## Resources

- [Devvit Docs](https://developers.reddit.com/docs)
- [CLAUDE.md](./CLAUDE.md) - Technical deep dive (migration notes, confirmed APIs)
- [README.md](./README.md) - User & moderator guide

---

## Questions?

Open an issue or ask in the PR. We're here to help!
