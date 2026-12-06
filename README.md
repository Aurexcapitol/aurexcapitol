# Aurex Capital — Investor Portal

Mobile-first PWA for managed crypto profit-sharing: marketing site, investor workspace and admin command center.
Next.js 16 (App Router) + Supabase (Postgres, Auth, private Storage), deployed to an Ubuntu VPS.

- Product spec: `Managed Crypto Profit-Sharing Platform — Product & Technical Specification.pdf`
- Build plan & coverage matrix: [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md)

## Local setup

Requirements: Node 24, Docker Desktop (running).

```bash
npm install
npm run db:start          # starts local Supabase (first run downloads images)
cp .env.example .env.local
# paste the API URL, anon key and service_role key printed by db:start into .env.local
npm run dev               # http://localhost:3000
```

Local service URLs (after `db:start`): Studio http://127.0.0.1:54323 · Mailpit (captured emails) http://127.0.0.1:54324

## Scripts

| Script                            | What it does                                     |
| --------------------------------- | ------------------------------------------------ |
| `npm run dev` / `build` / `start` | Next.js dev server / production build / serve    |
| `npm run typecheck`               | Generates route types, then `tsc --noEmit`       |
| `npm run lint` / `format`         | ESLint / Prettier                                |
| `npm test`                        | Unit tests (Vitest)                              |
| `npm run db:reset`                | Re-applies all migrations + `supabase/seed.sql`  |
| `npm run db:test`                 | Database tests (pgTAP) in `supabase/tests/`      |
| `npm run db:lint`                 | Postgres linter over the schema                  |
| `npm run db:types`                | Regenerates `src/lib/supabase/database.types.ts` |

## Architecture rules

- **Money moves only in Postgres functions** (B3/B4) or trusted server code. The browser never writes balances.
- **Row-Level Security everywhere.** Investors read only their own rows. Admins need role `ADMIN` **and** a TOTP-verified session (`aal2`), enforced in the database by `public.is_admin()`.
- **Ledger is append-only.** `ledger_transactions` and `admin_actions` reject UPDATE/DELETE/TRUNCATE, including from the service role.
- **Private files only.** Storage buckets have no client policies. Uploads use server-issued signed upload URLs; reads use 15-minute signed URLs.
- **Never cache balances.** `/dashboard`, `/admin` and `/api` send `Cache-Control: no-store`; `cacheComponents` is off on purpose.
- **Domain folders.** Feature code lives in `src/features/<domain>`; shared UI in `src/components/ui`.
- **Migrations are the source of truth** for tables, indexes, functions and policies: `supabase/migrations/*.sql`.

## Promoting an admin (local)

Sign up normally, then in Studio's SQL editor:

```sql
update public.profiles set role = 'ADMIN' where email = 'you@example.com';
```

The admin must then enrol TOTP before `/admin` (and admin data) becomes accessible.
