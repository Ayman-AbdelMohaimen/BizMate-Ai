# ADR-001: Stack Reconciliation (GitHub Express+Vite+Firebase vs Docs Next.js+Supabase)

**Status:** Accepted (Confirmed 2026-12-06 — Preserve & Complete Existing Codebase)  
**Date:** 2026-12-06  

## Context & Conflict Identified
During Phase 0 inspection, a direct conflict was discovered between the documentation and the partial codebase pushed to `https://github.com/Ayman-AbdelMohaimen/BizMate-Ai` (`65ea9db`):

- **`Docs/02-BRD.md`, `Docs/03-PRD.md`, `Brand-Kit/BRAND-GUIDELINES.md`, Execution Prompt §8:** Specify **Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + Supabase (PostgreSQL + Auth + RLS + pgvector)**.
- **GitHub Repo (`65ea9db`):** Contains ~5,500+ lines of working TypeScript backend & React UI built with **Express + Vite SPA + Drizzle ORM (`pg`) + Firebase Auth**, with `package.json` empty (0 bytes) and missing frontend entrypoint (`src/main.tsx`, `src/App.tsx`) + 4 UI views.

## Options Evaluated (Green Code Decision Framework, 1–5)

| Option | Perf | Energy | Simplicity | Maintainability | Bundle/Size | Total | Summary |
|---|---|---|---|---|---|---|---|
| **A. Keep Express + Vite SPA + Drizzle, upgrade DB to Supabase Postgres + RLS + pgvector, keep Auth pluggable (Supabase Auth or Firebase)** | 5 | 5 | 5 | 4 | 5 | **24/25** | Zero rewrite; fastest path to runnable product; smallest client bundle (Vite tree-shaking + `React.lazy`); preserves all 35+ working API routes & AI orchestrator |
| **B. Migrate everything into Next.js App Router + Supabase SSR** | 4 | 4 | 3 | 5 | 4 | **20/25** | Matches `Docs/` & Brand Kit verbatim; gives SSR/SEO & unified deployment on Vercel, but requires rewriting `server.ts` (1,984 lines) into Next.js Route Handlers and adapting `AuthGate.tsx` |
| **C. Hybrid: Keep Express/Core services or Next.js API routes, swap Firebase Auth -> Supabase Auth immediately** | 4 | 4 | 4 | 5 | 4 | **21/25** | Removes missing `firebase-applet-config.json` dependency and unifies Auth + Postgres + RLS + `pgvector` inside one Supabase project |

## Decision (Accepted)
**Option A/C Confirmed:** Preserve and complete the existing `Ayman-AbdelMohaimen/BizMate-Ai` Express + Vite + React + TypeScript + Drizzle PostgreSQL codebase (`65ea9db`), upgraded with:
1. Valid `package.json`, `tsconfig.json` (`strict: true`), `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, and Zod-validated `src/server/env.ts`.
2. Dual-mode PostgreSQL driver (`pg.Pool` for Supabase/external Postgres via `DATABASE_URL` or `SQL_*`, plus embedded PostgreSQL `@electric-sql/pglite` for zero-config local dev & real PostgreSQL RLS integration testing).
3. Multi-provider Auth (`src/server/auth-native.ts` `scrypt` + HS256 JWT out of the box, plus optional Supabase JWT & Firebase Auth adapters).

## Owner Confirmation Status
Resolved by owner instruction on 2026-12-06 ("استكمال ماهو عليه و تشغيله").
