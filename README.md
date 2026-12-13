# Treviko

A mobile-first personal training app with **Kivo**, an AI coach that connects your goals, training plans and recorded workouts. Nutrition coaching is optional.

Built with Next.js App Router, TypeScript, Tailwind CSS, Supabase and the OpenAI API.

## Features

- Personalised training and nutrition proposals, with explicit confirmation before saving.
- Persistent Kivo conversations, today’s workout guidance and comparisons based on compatible recorded workouts.
- An exercise library with equipment filters, movement instructions and 48 anatomical illustrations.
- Workout start/resume, set logging, completion, effort feedback and immutable training history.
- Progress summaries based on saved sessions.
- Account authentication, profile preferences, password recovery and account deletion.
- Responsive desktop and mobile navigation, with a web app manifest for compatible browsers. Workout logging and coaching require a connection.

## Getting started

Use Node.js 24 and npm.

```sh
git clone https://github.com/martinsonogu/treviko.git
cd treviko
nvm use
npm ci
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. Home and the exercise library work without service credentials. Account features require Supabase; live coaching also requires your own OpenAI credentials.

## Configuration

Keep credentials in `.env.local`, which is ignored by Git. The [environment template](.env.example) lists all settings. Use your own development services.

| Variable                               | Purpose                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `APP_ORIGIN`                           | `http://localhost:3000` locally; your HTTPS origin in production             |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase project URL                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable key, or legacy anon key                             |
| `SUPABASE_SECRET_KEY`                  | Server-only secret key, or legacy service-role key                           |
| `OPENAI_API_KEY`                       | Server-only key for live coaching                                            |
| `OPENAI_MODEL`                         | A model available to your project that supports Responses structured outputs |
| `USDA_FDC_API_KEY`                     | Optional live USDA nutrition lookups                                         |

### Local Supabase

Install Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), start Docker, then run:

```sh
supabase start
supabase status
```

Copy only the local API URL, publishable key and server secret into `.env.local`. The CLI may label the keys `anon` and `service_role`. Keep the secret on the server. Restart the app after editing the file. The local stack applies the migrations in `supabase/migrations/`; check them with `supabase migration list --local`. Use the local email inbox shown by `supabase status` for signup and recovery messages. If Docker cannot be reached, open Docker Desktop and wait for `docker info` to succeed before running `supabase start` again. Run release checks against a disposable local project with synthetic data.

### Hosted development Supabase

Create a separate development project, configure its URL and keys, and set Auth's Site URL to `http://localhost:3000`. Allow these redirect URLs under that origin: `/auth/confirm`, `/auth/confirm?next=/reset-password` and `/reset-password`.

```sh
supabase link --project-ref YOUR_DEVELOPMENT_PROJECT_REF
supabase migration list --linked
supabase db push --linked --dry-run
supabase db push --linked
```

Review the target and migration list before applying. Existing manually created schemas need migration-history reconciliation rather than repeated initial migrations or a database reset.

### AI and nutrition

Set your OpenAI key and model, then restart the app. Live calls incur charges. User/global rate, concurrency and token limits are built in; configure model prices before enabling monetary caps. Set `OPENAI_REASONING_EFFORT` only when supported by your chosen model.

`NUTRITION_ALLOW_FIXTURES=true` enables development nutrition fixtures. Nutrition calculations use reference data separately from AI-generated descriptions. `npm run nutrition:import -- --apply` writes reference data to the configured database; use your development project. Add `--live` for USDA source records.

## Development

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run typecheck and build sequentially because both generate Next.js type files. Tests mock paid AI calls and include PostgreSQL/PGlite ownership and persistence checks. No live credentials are required for these checks.

Validate the released exercise images with `node scripts/audit-exercise-illustrations.mjs`. See [CONTRIBUTING](CONTRIBUTING.md) for Git hooks, browser checks and local integration tests.

## Architecture

| Area                                     | Location                                                 |
| ---------------------------------------- | -------------------------------------------------------- |
| App routes and responsive UI             | `src/app/`, `src/components/`                            |
| Kivo safety, context and metering        | `src/lib/coach/`, `src/lib/persistence/`                 |
| Plan proposals and confirmation          | `src/lib/coaching/`                                      |
| Workout lifecycle and progression        | `src/lib/workouts/`                                      |
| Exercise and nutrition reference data    | `src/lib/training/`, `src/lib/nutrition/`                |
| Authentication and profiles              | `src/lib/auth/`, `src/lib/profile/`, `src/lib/supabase/` |
| Database schema and local Auth templates | `supabase/`                                              |

Private operations use authenticated `/api/v1` handlers and Supabase ownership checks/RLS. Workout writes use version protection and idempotent completion. Kivo compares compatible saved performances within bounded history; it does not infer unrecorded workouts or physiological improvements. Plan changes require confirmation.

## Deployment

Build with `npm run build` and serve with `npm run start` on a supported Node.js host. Use a separate production Supabase project and server-managed secrets.

For `https://treviko.fit`, set `APP_ORIGIN=https://treviko.fit` and make the hosting edge redirect HTTP and any alternate hostname to that HTTPS origin. Enable HSTS at the edge after checking HTTPS and certificate renewal. The app sets frame, content-type and referrer headers. Test authentication callbacks behind the production proxy with the correct external scheme and host.

Set the Supabase Auth Site URL to `https://treviko.fit` and allow these exact URLs:

- `https://treviko.fit/auth/confirm`
- `https://treviko.fit/auth/confirm?next=/reset-password`
- `https://treviko.fit/reset-password`

Before opening signups:

- Confirm the production migration history and back up the database before applying reviewed migrations. Verify a restore to a separate project.
- Configure production email delivery and test signup, verification, recovery and expiry. Keep local and preview redirects out of the production allowlist.
- Set production Supabase credentials and rebuild after changing `NEXT_PUBLIC_*`. Set `NUTRITION_ALLOW_FIXTURES=false` and use reviewed source-backed nutrition data.
- Configure the AI provider model, request and daily token limits. Set current input and output prices before enabling USD caps. Monitor aggregate usage, errors and spend without collecting prompts or private account data in application logs. Redact authentication callback query strings from access logs.
- Publish the operator’s privacy notice covering profile, workout and conversation storage, data sent to OpenAI, retention, deletion and a contact channel. Verify the deployed notice and account deletion flow.

CI runs checks. Database changes and deployments are separate operations.

## Known limitations

- Kivo uses bounded history and compares compatible saved performances. Logged activity is not evidence of schedule adherence or a physiological change. Kivo provides general fitness and nutrition education. It is not medical care.
- A temporary workout adaptation is advice. Plan changes require proposal confirmation. An eligible restored Kivo reply can link to the current workout state. Original action links from historical replies are not stored.
- Treviko includes a manifest and icons. It does not ship a service worker or support offline synchronisation.
- Workout start verifies the current profile and programme on the server. A profile edit racing between the eligibility read and the database insert can leave a just-started session with the earlier prescription.

- Local sign-out and sign-in were checked with real authentication. Forced token expiry and production email recovery still need staging verification.

## How to contribute

Read [CONTRIBUTING](CONTRIBUTING.md), find an [issue](https://github.com/martinsonogu/treviko/issues), and open a focused pull request. Follow the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities through the [private security process](SECURITY.md).

## Licence

Code and documentation: [MIT](LICENSE), copyright 2026 Treviko contributors.

The 48 authorised exercise illustrations use [CC BY 4.0](public/exercises/LICENSE.md). Dependencies and source data retain their own terms.

### Treviko branding

The Treviko project owner generated the original branding artwork using their ChatGPT account. To the extent of the rights they hold, the owner permits redistribution of the following assets as part of the original Treviko project, including commercial redistribution and technical modifications required for packaging, resizing, and deployment:

- `public/branding/treviko-source.png` (original source PNG retained in Git history, absent from the current tree)
- `public/branding/treviko-logo.png`
- `public/icons/treviko-192.png`
- `public/icons/treviko-512.png`
- `public/icons/treviko-maskable-512.png`
- `src/app/apple-icon.png`
- `src/app/favicon.ico` (the current Treviko version)

Retain applicable branding and attribution notices. Independently branded forks must replace the Treviko branding. This permission grants no right to impersonate the official Treviko service at `https://treviko.fit` or imply endorsement or affiliation. The MIT licence for the application code and documentation excludes the artwork and icons listed above.

### Historical Next.js scaffold

The original `src/app/favicon.ico` and `public/{file,globe,next,vercel,window}.svg` in commit `bacfd62` match the Next.js v16.4.5 scaffold. The current tree has a Treviko favicon and omits the five starter SVGs. The upstream copyright and permission notice is retained in [Third-party notices](THIRD_PARTY_NOTICES.txt).
