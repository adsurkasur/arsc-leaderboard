# Activity Log

### [2026-12-06] [Vero + Kael / Stage 7R Production Closeout & Multi-Zones Merge]
- **Goal**: Close out Stage 7R on production Supabase `arsc` (`jyznguhencjwtzupxjjk`) and merge `feat/multi-zone-basepath` into `main`.
- **Actions**:
  - Owner executed `deployment/remote/stage7_operations.sql` manually in Supabase SQL Editor on `arsc`.
  - Kael completed read-only post-verification (`verify_stage7_operations.sql`): `35` checks, `18 PASS`, `17 OBSERVED`, `0 FAIL`; both new Stage 7 tables (`leaderboard_case_messages` with 3 backfilled rows, `leaderboard_notifications` with 0 rows) have RLS enabled, 7 functions locked with `search_path=""`, 2 triggers active, FKs set to `ON DELETE RESTRICT`, and all 8 protected table fingerprints + 7 identity functions + 2 `auth.users` triggers 100% intact.
  - Merged `origin/feat/multi-zone-basepath` into `main` cleanly (resolved `logs/ACTIVITY_LOG.md` only).
- **Verification**: `npm run test:ci`, `npx tsc --noEmit`, `npx next build --webpack` post-merge.

### [2026-12-06] [Vero + Reno / Align Rapor link policy & arsc-test Stage 7R]
- **Goal**: Align Leaderboard Rapor linking policy with Halo PSDM (`published` & `is_active = true` only) and verify full Stage 7R cycle on 1:1 `arsc-test` staging.
- **Actions**:
  - Updated `src/lib/actions/raporIdentity.ts`, `contracts/rapor-leaderboard.v1.json`, `scripts/verify-rapor-contract.mjs`, and `tests/actions/rapor_link.test.ts` to require active published Rapor releases (`requiresActiveRelease: true`).
  - Verified full Stage 7R lifecycle (`preflight` -> `apply` -> `verify` -> `rollback` -> `re-apply` -> `verify`: 35 checks, 0 FAIL) and `get_leaderboard_reference_members()` (111 `RTP_2026` members) on `arsc-test`.
- **Verification**: `npm run test:ci` (36/36 unit + 5/5 sync + contract), `tsc --noEmit`, `next build --webpack` (7/7 pages).

### [2026-09-28] [Claude Code / Multi-Zones basePath]
- **Goal**: Make Leaderboard servable at `/app/leaderboard` on the shared ARSC domain **without changing current production**.
- **Actions**:
  - Added `src/lib/base-path.ts`. `BASE_PATH` comes from `NEXT_PUBLIC_BASE_PATH`, is empty by default, and is validated.
  - Wired `basePath` in `next.config.ts`.
  - Routed the 4x `next/image` `/arsc-logo.png` sources and the favicon metadata through `withBase()`.
  - The signup `emailRedirectTo` now includes `BASE_PATH`.
  - Added a `← ARSC` back link in the Header, shown only when `BASE_PATH` is set.
  - Added `tests/actions/base_path.test.ts` to `test:unit`.
- **Files**: src/lib/base-path.ts, tests/actions/base_path.test.ts, next.config.ts, app/{layout,auth/page}.tsx, src/components/{layout/Header,modals/AboutModal}.tsx, src/hooks/useAuth.tsx, package.json, docs/MULTI_ZONE_MIGRATION.md, logs/*.
- **Verification**:
  - `npm run lint`: 0 errors (8 pre-existing warnings).
  - `npm run test:ci`: unit 38/38, sync 5/5, and the Rapor-Leaderboard contract passed.
  - Standalone build (CI placeholder Supabase env): `/`, `/auth`, `/leaderboard`, the favicon, the logo, and `/_next/image` all return 200, with no back link.
  - Zone build (`NEXT_PUBLIC_BASE_PATH=/app/leaderboard`) served through arsc-home with `ZONE_LEADERBOARD_URL`:
    - All of the pages and assets above return 200 under `/app/leaderboard`.
    - In the browser, the Layanan card opens `/app/leaderboard`, `_next` assets load from the zone, and `← ARSC` returns to `/id`.
    - The only errors were refused connections to the placeholder Supabase, as expected.
- **Gate**: Stage 7R still applies to any deploy of `main`. This PR adds no runtime change while the env var is unset.

### [2026-09-28] [Claude Code / Planning + Documentation]
- **Goal**: Document the approved plan to serve Leaderboard at `/app/leaderboard` under one ARSC domain (Next.js Multi-Zones, main zone = new repo `arsc-home`), for handoff.
- **Actions**: Read-only basePath readiness audit at `298c8b8`, covering `next/image` string sources, favicon metadata, `emailRedirectTo`, and the proxy location. Wrote the migration spec with an explicit Stage 7R release gate. Added a planned-change section to the maintainer guide. Recorded DEC-003. Replaced the literal `\n` artifacts at the end of `AGENTS.md` and `logs/README.md` with real newlines.
- **Finding (not fixed)**: `src/proxy.ts` sits beside `src/` while `app/` is at the root, so Next probably never runs it. Documented in `docs/MULTI_ZONE_MIGRATION.md` for a separate change.
- **Files Modified**: `docs/MULTI_ZONE_MIGRATION.md` (new), `docs/MAINTAINER_GUIDE.md`, `AGENTS.md` (EOF artifact only), `logs/*`.
- **Verification**: Documentation only, no code changed. Every referenced path and line was re-grepped at this commit.
### [2026-09-16 18:05] [Claude / Staff DevOps]
- **Goal**: Restore the `Quality gate` workflow without weakening the audit, lint, test, or build steps.
- **Diagnosis**: Run `35085130024` (`quality` job) failed at `npm audit --audit-level=high` (Security & Dependency Audit): `next@16.2.12` (critical GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4), `sharp@0.35.3` (high GHSA-rgj7-g3m4-5g8c), `js-yaml@4.3.1` (high GHSA-2883-xcg3-v3hh, via `eslint`).
- **Root causes & actions**:
  - Raised the `next` floor to `^16.3.3` (lock resolves 16.3.5) and the existing `sharp` override to `^0.35.4`; refreshed `js-yaml` to 4.3.2 inside its semver range. No `--force`, no major bumps.
  - Next.js 16.3 type-checks through the TypeScript CLI by default (vercel/next.js#96497), which surfaced latent errors that a standalone `tsc --noEmit` also reports: TS5097 `.ts` extensions in four test imports (aligned with the extensionless imports every sibling test already uses) and TS2339 on `syncRaporMembers` results, whose inferred return type widened `success` to `boolean`. Declared an explicit `SyncRaporResult` discriminated union at the source; no test assertion changed.
- **Files Modified**: `package.json`, `package-lock.json`, `src/lib/actions/syncRapor.ts`, `tests/actions/rapor_identity.test.ts`, `tests/actions/rapor_link.test.ts`, `tests/actions/shared_profile.test.ts`, `tests/actions/syncRapor.test.ts`, `logs/*`.
- **Verification**: `npm ci`; `npm audit --audit-level=high` → 0 vulnerabilities; `npm run lint` → 0 errors (8 pre-existing warnings); `npm run test:ci` → 40/40 pass; `npx tsc --noEmit` → exit 0; `npm run build` → exit 0; `npm run test:e2e` → 5/5 pass.

### [2026-09-16 17:25] [Antigravity]
- **Goal**: Initialize modular logging system and mandatory agent protocols.
- **Actions**: Created `logs/` directory and established `AGENTS.md`.
- **Files Modified**: `AGENTS.md`, `logs/README.md`, `logs/ACTIVITY_LOG.md`, `logs/DECISION_LOG.md`, `logs/CHANGELOG.md`.
- **Verification**: Git status verified.
