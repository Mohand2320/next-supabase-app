# AGENTS.md — DentiPro

Dental-clinic management app. All docs and UI are in French. Detailed docs live in [`docs/`](docs/README.md); this file only holds what an agent needs to work safely.

## Stack
Next.js 16 (App Router) · React 19 · TypeScript 5 · Tailwind CSS v4 · Supabase · Zod v4 · Framer Motion 12 · dnd-kit

## Commands
| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint (flat config) — the codebase has pre-existing lint errors; do not add new ones |
| `npx tsc --noEmit` | Type check (no npm script) |
| `npm run env:dev` / `env:prod` / `env:show` | Copy `.env.development` / `.env.production` to `.env.local`, or show the active one |

No test framework is configured.

## Environment
- Required vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Template: `.env.example` (the only versioned env file).
- `.env.development` / `.env.production` / `.env.local` are **gitignored** and must be created locally from `.env.example`.
- Never commit a file containing keys (see `.gitignore`).

## Project layout
```
src/
  app/            routes only: pages, layouts, API route handlers
  features/<x>/   one folder per business module: components/ hooks/ services/ schemas/ types/ mappers/
                  agenda (rdv) · patients · seances · odontogram · queue · users (admin + profile)
  components/ui/  generic reusable UI
  hooks/          generic hooks (use-paginated-list)
  lib/            cross-cutting: supabase/ clients, auth/ guards & permissions
  proxy.ts        Next.js 16 proxy (ex-middleware)
supabase/         migrations/, seed.sql, archive/ (legacy SQL — never execute)
docs/             architecture, setup, business rules, specs, QA reports
.claude/          shared Claude Code settings, commands and subagents
```
- New code for a module goes in `src/features/<module>/`. A feature may import another feature's public files (e.g. `queue` uses `agenda/components/PatientConversionModal`), but keep shared generic code in `components/ui`, `hooks` or `lib`.
- Pages in `src/app/` should stay thin and delegate to feature components.
- `@/` maps to `src/`. Use `@/` imports, not deep relative paths.

## Supabase clients
| File | When to use |
|---|---|
| `src/lib/supabase/client.ts` | Browser — Client Components |
| `src/lib/supabase/server.ts` | Server — Server Components, Route Handlers, Server Actions (cookies) |
| `src/lib/supabase/admin.ts` | **Admin only** — service role key, bypasses RLS. Never import in client code. |

## Auth & access control (single clinic: 1 dentist + assistants)
- Roles: `dentiste` (full access) and `assistant` (everything **except** user management and the finance dashboard). There is no `admin` role; the `user_profiles.is_admin` column is no longer used.
- Rules live in `src/lib/auth/permissions.ts` (`can(role, 'users.manage' | 'finance.read')`) and are mirrored in the DB by RLS (`supabase/migrations/*_controle_acces_cabinet.sql`: `is_active_staff()`, `is_dentiste()`).
- `src/proxy.ts` protects `/dashboard/*` and `/update-password`, redirects `/` and `/login` to `/dashboard` when logged in, and signs out users whose `user_profiles.is_active` is false.
- The proxy `matcher` **excludes** `/api`: every API route must call `requireStaff()` or `requireCapability(...)` from `src/lib/auth/guards.ts`. Restricted pages use the same guard in their `layout.tsx` (`finances/`, `utilisateurs/`).
- User-management Server Actions (`features/users/services/admin.service.ts`) check `users.manage` and use the service-role client.

## API routes (`src/app/api/`)
| Route | Methods |
|---|---|
| `patients` · `patients/[id]` | GET POST · GET PUT DELETE |
| `patients/[id]/treatments` · `…/[treatmentId]` | GET · DELETE (new treatments go through `nouvelle-seance`) |
| `rdv` · `rdv/[id]` | GET POST · GET PUT DELETE |
| `rdv/[id]/status` | PATCH — state machine `PLANIFIE → CONFIRME → TERMINE / ANNULE` (see `features/agenda/types/rdv.ts`) |
| `rdv/[id]/convert-patient` · `queue/[id]/convert-patient` | POST |
| `queue` · `queue/[id]` · `queue/[id]/status` · `queue/reorder` | GET POST · DELETE · PATCH · PATCH |
| `dentistes` · `finance/dashboard` | GET · GET (dentist only) |

## Data conventions
- DB columns are French snake_case (`nom`, `prenom`); API types are English camelCase. **Do not rename columns** — mappers in `features/*/mappers/` translate.
- Zod schemas live in `features/*/schemas/`.
- `features/*/services/` are client-side `fetch` wrappers, except `users/services/admin.service.ts` and `user.service.ts`, which are `'use server'` modules.

## Database
- Schema = timestamped files in `supabase/migrations/`, applied in order. RLS policies in `…08_rls_policies.sql`. See `supabase/README.md` before running `supabase db push` (existing DBs need `migration repair`).
- Add a new migration file; never edit one already applied.

## Gotchas
- `admin.service.ts` uses `listUsers({ perPage: 100 })` — raise it if the user count grows.
- `build:clean` uses `--no-optional`; don't switch to `npm ci` without checking native deps (sharp).

## CI
- `backup.yml` — daily `pg_dump` artifact (30 days), secret `SUPABASE_DB_URL`.
- `supabase-keepalive.yml` — Sun/Wed ping to avoid free-tier pausing.
