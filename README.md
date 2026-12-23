# Triage

**A severity-prioritized moderation queue for Reddit**

*Reddit Devvit hackathon project · May 2026*

Triage is a Devvit app that helps moderators surface urgent reports without treating every item in a chronological queue as equally important. It combines configurable report classification, inline moderation, action history and notifications.

[Project submission](SUBMISSION.md) · [Contributing](CONTRIBUTING.md) · [Application configuration](devvit.json)

## Features

| Tier | Typical reports |
| --- | --- |
| Urgent | Threats, harassment, crisis-related language and moderator flags |
| Review | Misinformation, impersonation and other reports requiring judgment |
| Routine | Spam, reposts and lower-priority reports |

- Inline approval and removal, with action history and time-limited undo.
- Configurable severity keywords and overrides for community-specific rules.
- Crisis-related notifications with rate limiting.
- Periodic queue refresh, moderation event updates and weekly summaries.

Triage is designed to assist human moderators, not replace their judgment or guarantee detection of every crisis. Keyword-based classification can miss context or surface false positives.

## Architecture

```mermaid
flowchart LR
  A[Reddit mod queue] --> B[Devvit backend]
  B --> C[Severity scoring]
  C --> D[Redis cache]
  D --> E[Express API]
  E --> F[Preact dashboard]
  F --> E
  E --> B
```

| Path | Responsibility |
| --- | --- |
| [src/](src/) | Devvit entry point, scoring, queue normalization, scheduler and API |
| [game/](game/) | Preact dashboard |
| [src/__tests__/](src/__tests__/) | Backend tests |
| [docs/](docs/) | Public-facing app documentation |

## Development

The project uses TypeScript, Devvit Web, Express, Preact, Vite and Vitest.

```bash
npm ci
cd game && npm ci && cd ..
npm run typecheck
npm test
npm run build
```

A Reddit/Devvit development account and an authorized test community are needed for live platform testing. The repository documents an earlier live test; current app listing availability and production operation are not established by this README.

## Configuration

| Setting | Purpose |
| --- | --- |
| `custom_urgent_keywords` | Additional urgent report keywords |
| `custom_review_keywords` | Additional review keywords |
| `routine_as_urgent` | Promote matching routine reports |
| `urgent_as_routine` | Demote matching urgent reports when community context warrants it |

The project submission notes and contribution guide provide further context.
