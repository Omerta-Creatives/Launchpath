# LaunchPath

LaunchPath is a full-stack career and academic funding workspace built with **Next.js 15**, **Neon Serverless Postgres**, and **Better Auth**. It unifies the **2027 Master's Scholarship Directory**, graduate admissions, research grants, remote jobs, ATS resume building, AI cover letters, essay coaching, recommender tracking, and interview preparation in one workspace.

## Core Capabilities

- **Better Auth + Neon Postgres Security**: Email/password authentication, password reset, session cookie caching, TOTP Two-Factor Authentication (2FA + backup codes), workspace JSON data export, and self-service account deletion.
- **2027 Master's Scholarship & Admissions Directory**: 38+ verified 2027 Master's/Doctoral scholarships (Chevening, Gates Cambridge, Knight-Hennessy, Erasmus Mundus Joint Masters, DAAD EPOS, JJ/WBGSP, Fulbright, Schwarzman, Rhodes, AI Colony, and more) plus 18 scholarship-linked graduate admissions tracks stored in Neon (`public.opportunity_catalog`) with coverage, discipline, and deadline filters.
- **Live Opportunity Feeds**: Blends Neon catalog data with Remotive (remote jobs), Grants.gov (federal grants), and the U.S. College Scorecard API.
- **Application Pipeline & Command Palette (`⌘K`)**: Kanban/list pipeline with search, track filters, CSV export, bookmark syncing, and instant `⌘K` search across your workspace and the 2027 directory.
- **AI Writing & Prep Studios**:
  - **ATS Resume Builder & AI Tailoring** (`/dashboard/resume`)
  - **Cover Letter Studio** with history, inline editing, and multi-page PDF export (`/dashboard/cover-letter`)
  - **Essays & Statements Studio** with **AI Essay Coach** (`Outline`, `Critique`, `Tighten`) (`/dashboard/essays`)
  - **Interview Prep Studio** with round tracking and **AI Prep Kit** STAR talking points (`/dashboard/interview-prep`)
- **Stripe Billing & Plan Quotas**: Server-enforced plan tiers (`starter`, `pro`, `team`) synced to `public."user"` via Stripe webhooks, plus automated daily Resend deadline reminder digests (`/api/cron/deadline-reminders`).

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Database**: Neon Postgres (`@neondatabase/serverless` & `pg`)
- **Authentication**: Better Auth (`better-auth` + `twoFactor` + `nextCookies`)
- **UI**: Tailwind CSS v4, Radix UI, Lucide Icons, Framer Motion, Sonner
- **AI**: OpenAI (`gpt-4o-mini` with deterministic fallbacks when `OPENAI_API_KEY` is unset)

## Local Setup

```bash
npm install --legacy-peer-deps
npm run dev
```

Create `.env.local`:

```bash
DATABASE_URL=postgresql://user:password@ep-your-branch.aws.neon.tech/neondb?sslmode=require
BETTER_AUTH_SECRET=your_random_32_plus_char_secret
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BASE_URL=http://localhost:3000

# Optional integrations
OPENAI_API_KEY=sk-...
COLLEGE_SCORECARD_API_KEY=...
ENCRYPTION_KEY=...
CRON_SECRET=...
RESEND_API_KEY=...
EMAIL_FROM="LaunchPath <reminders@yourdomain.com>"
STRIPE_SECRET_KEY=...
STRIPE_WEBHOOK_SECRET=...
STRIPE_PRICE_PRO=...
```

## Database Migrations (Neon Postgres)

SQL migrations live in `neon/migrations/`:

- `neon/migrations/0001_neon_full_schema.sql` — Full bootstrap schema for a new Neon database (Better Auth tables, workspace tables, and `opportunity_catalog`).
- `neon/migrations/0002_workspace_upgrades.sql` — Adds interview round/prep columns and `contact_messages`.
- `neon/migrations/0003_better_auth.sql` — Zero-downtime migration from legacy auth tables to Better Auth `public."user"` / `public."account"`.
- `neon/migrations/0004_opportunity_catalog.sql` — Creates `public.opportunity_catalog` for the 2027 Master's Scholarship & Admissions Directory.

## Scripts

- `npm run dev` — Start Next.js dev server with Turbopack
- `npm run build` — Production build
- `npm run lint` — ESLint check
- `npm test` — Vitest unit test suite
