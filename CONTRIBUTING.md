# Contributing to Treviko

Contributions improve personal training, accessibility and the developer experience. Read the [README](README.md) for setup and the [code of conduct](CODE_OF_CONDUCT.md) for community expectations.

## Contribution workflow

1. Check [existing issues](https://github.com/martinsonogu/treviko/issues). Choose a small issue or discuss the scope of larger work with a maintainer.
2. Create a focused branch from `main`.
3. Use your own local/development Supabase and OpenAI services. Maintainers do not provide production credentials.
4. Implement the change and add relevant regression coverage.
5. Run the checks below and open a pull request describing the change and validation.

Keep unrelated formatting, generated files and dependency updates out of the change. Read `AGENTS.md` and the installed Next.js guides under `node_modules/next/dist/docs/` when changing application code.

## Checks and Git hooks

Use Node.js 24 and `npm ci`. Husky installs the pre-commit hook for local Git checkouts. It skips CI, production-only installs and source archives without `.git`. Run `npm run prepare` if dependencies were installed before the hook was configured.

The hook runs ESLint and Prettier checks on applicable staged files, separately from the full suite and build. Repository-wide Prettier still has legacy formatting debt. To fix formatting, format only your intended files, review the diff and stage them again:

```sh
npm run format -- path/to/file.tsx
git add path/to/file.tsx
```

Run these checks before opening a pull request:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run typecheck and build sequentially. CI runs these four checks on pull requests. Tests mock paid AI calls and use PostgreSQL/PGlite for database protections.

Run `npm run check:supabase` to check a configured Supabase project’s tables and RPC functions in read-only mode.

Optional Chrome checks:

```sh
npm run test:navigation
npm run test:typing
npm run test:workouts
```

Use `NAV_FIXTURE=coach npm run test:navigation` or `NAV_FIXTURE=settings npm run test:navigation` to check those layouts. Set `CHROME_BIN` if Chrome/Chromium is not at the scripts' default macOS path. Report tested viewport sizes and whether transport was mocked; distinguish browser emulation from physical-device testing.

For the opt-in local integration test, start local Supabase and the app, set local credentials in `.env.local`, then run:

```sh
TREVIKO_LOCAL_INTEGRATION=true APP_ORIGIN=http://localhost:3000 npm run test:integration
```

This test uses real local Auth and PostgREST and creates two temporary users for cross-account isolation and deletion checks. It uses loopback URLs and sends no valid AI request. For a source-only check, the regular suite uses an in-memory Postgres runtime and mocked providers.

To check Kivo against the live model before changing the model or a prompt, set `OPENAI_API_KEY` and `OPENAI_MODEL` in `.env.local`, then run:

```sh
TREVIKO_LIVE_EVAL=true npm run eval:kivo
TREVIKO_LIVE_EVAL=true npm run eval:kivo -- --only safety-injury,plan-equipment
```

It runs a fixed set of synthetic conversations and plans through the real coach and plan services, then checks the replies: no internal wording, no model-generated nutrition numbers or invented prices, no repeated questions, plans and swaps that use only confirmed equipment, and the exact safety replies from `src/lib/coach/safety.ts`. It prints pass or fail per case with its token usage, and a cost estimate if `OPENAI_INPUT_PRICE_PER_MILLION` and `OPENAI_OUTPUT_PRICE_PER_MILLION` are set. It sends only these synthetic cases, never touches Supabase, and uses the app's `COACH_*` timeouts, output caps and daily token limit (a full run uses roughly 70,000–110,000 tokens, so raise `COACH_DAILY_TOKEN_LIMIT` for the run if it stops early). It spends API credit, does nothing without `TREVIKO_LIVE_EVAL=true`, and never runs in CI. Model replies vary, so rerun a failing case before treating it as a regression. The checks themselves are tested offline in `tests/kivo-eval-checks.test.mjs`.

For a beta candidate, separately check signup and verification through the local email inbox, then onboarding, proposal confirmation, starting and resuming a workout, partial and full completion, History, Progress, preference review, conversation restore, and sign-out and sign-in. Use synthetic accounts. Record authenticated and mocked browser results separately. Run paid AI checks only on an approved development project with explicit request and token caps.

## Review boundaries

Authentication, Supabase RLS/ownership, privileged operations, AI cost controls, migrations and deployment changes require focused maintainer review and targeted failure/security tests. A pull request does not authorise a hosted migration or deployment. Add new migrations rather than editing migration history.

Preserve explicit plan confirmation, immutable workout prescriptions, concurrency protection and idempotent completion. Keep private records owner-scoped, AI calls bounded and mockable, and nutrition calculations grounded in reference data. Never commit credentials or real user data.

UI changes need visible keyboard focus, accessible labels, reduced-motion support and mobile safe-area clearance. Check 375px, 390px and desktop widths where relevant.

## Licensing and reporting

Code/documentation contributions use the [MIT licence](LICENSE). Exercise illustrations use [CC BY 4.0](public/exercises/LICENSE.md). Contribute material you have permission to provide, with source and redistribution terms for third-party assets. No CLA or DCO requirement is configured.

Report vulnerabilities privately as described in [SECURITY](SECURITY.md), not in public issues or pull requests.
