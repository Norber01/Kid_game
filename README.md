# FuNPath

**Learn. Play. Create. Share.** A learning platform for Ghanaian learners (Basic 4 to SHS) and the centres, schools and clubs that teach them: lessons with hands-on activities, server-marked quizzes, skill games, a tomato-market business simulation, and a create studio for games and websites.

![Learner home](docs/screenshots/03-learner-home.png)

## Try it in two minutes (no accounts needed)

```bash
corepack enable           # gives you pnpm
pnpm install
pnpm dev                  # http://localhost:3000
```

Demo mode runs the **real server logic** in the browser against sample data, so you can sign in as a learner, teacher, branch admin or org admin from the sign-in page. Reset demo data from the same page.

## What is built

| Area | For | What it does |
| --- | --- | --- |
| Lessons | Learners | 18 lessons across Maths, English, Science, ICT, Business and Creative Arts, each with checks plus match, order, sort, fill-the-blank and flashcard activities |
| Quiz Arena | Learners | 15 quizzes (single, multi, true/false, number, short answer). Answers never reach the browser; the server marks and times every attempt |
| Game Zone | Learners | Math Race, Typing Ninja, Word Hunter. The server issues the seed and replays every move, so bots and edited scores are rejected |
| Business World | Learners + teachers | Tomato trading over 6 to 10 weeks: suppliers, storage, markets, prices, seeded news events, an append-only coin ledger, a weighted 0 to 100 class score, and an end-of-game reflection |
| Create Studio | Learners | Block-based game builder (runs in a locked-down sandbox iframe with no network) and a website builder |
| Gallery | Everyone | Teacher-approved projects only, shown under a nickname, with a fixed set of emoji reactions and a report button. No messaging |
| Badges & XP | Learners | Levels, streaks, daily XP caps and badges |
| Class page | Teachers | Roster (with under-13 consent), assignments, results, Business World control room, project review queue, announcements |
| Quiz bank | Teachers | Browse all quizzes with answer keys, and write new ones |
| Overview / People | Admins | Branch comparison from a nightly rollup, audit log, staff accounts |
| Live Quiz, Billing | — | Marked "Coming soon" (milestones M9 and M11) |

Screenshots of every screen are in [`docs/screenshots`](docs/screenshots).

## How it fits together

```
apps/web         Next.js static export (Cloudflare Pages), PWA, works on low-end Android
apps/sandbox     The student-game runtime, served from its own domain, no network access
functions        Cloud Functions (2nd gen, europe-west1): one callable per trusted action
workers/media    Cloudflare Worker: checks the Firebase token, signs short-lived R2 links
packages/sim     Business World engine (pure, deterministic, shared by server and client)
packages/shared  Roles, data models, quiz marking, games, XP, lesson and quiz content
packages/core    All trusted logic, written against a Store interface (Firestore in
                 production, in-memory in tests and in the demo)
firestore.rules  Every tenant record under orgs/{orgId}/…; clients cannot write scores,
                 XP, coins or roles
tests/rules      Rules tests against the Firestore emulator
```

Ground rules from the architecture plan:

- **The browser is never trusted** with scores, coins, XP or permissions. Every such write goes through a Cloud Function that re-checks the caller's custom claims `{orgId, role, centreIds}`.
- **Tenant isolation.** Everything lives under `orgs/{orgId}/…`, and the rules compare it with the caller's `orgId` claim. Rules tests include the required negative case: org A's admin cannot read org B's class.
- **Child safety.** No direct messages, pseudonyms in public, a fixed reaction set, teacher approval before anything is published, guardian consent recorded for under-13s, and an audit log for sensitive actions.
- **Money is integers.** Coins are stored in hundredths, and every change is a ledger entry with an idempotency key. Cash never goes below zero, and loans are off in v1.

## Commands

```bash
pnpm dev            # web app on :3000 (demo mode by default)
pnpm test           # unit tests: engine, shared, server logic, media worker
pnpm test:rules     # Firestore rules tests (needs Java 21+, starts the emulator)
pnpm test:e2e       # whole journey in real Firebase mode on the emulators (school → teacher → learner)
pnpm typecheck      # every package
pnpm build          # static site into apps/web/out
pnpm --filter functions build   # bundle Cloud Functions into functions/lib
```

CI (`.github/workflows/ci.yml`) runs all of these on every push.

## Going live

See **[docs/SETUP.md](docs/SETUP.md)**: the step-by-step checklist for Firebase, Cloudflare, domains and the legal pieces.
