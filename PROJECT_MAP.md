# BizMate AI — Project Map

**Updated:** 2026-12-06 · **Phase:** Runnable MVP Foundation + Hardened Core (`typecheck`, `vitest`, `vite build` passing)  
**Git Remote:** `origin` → `https://github.com/Ayman-AbdelMohaimen/BizMate-Ai`

---

## 1. Application Entrypoints & Configuration
- `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `vercel.json`, `.env.example`, `.gitignore`
- `server.ts` & `api/index.ts` — Modular Express API server + Vercel Serverless adapter + Vite dev middleware + production static host + rate limiting + security headers.
- `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css` — React 18 SPA shell with `React.lazy` views, AR RTL / EN LTR switching, Dark/Light themes, and PWA service worker registration.
- `public/manifest.webmanifest`, `public/sw.js`, `public/brand/` — Lightweight Green Code PWA manifest, shell cache, official Copilot Helmet logos (`bizmate-icon-color.svg`), and 4 character state PNGs (`01..04`).

## 2. Server Modules (`src/server/`, `src/middleware/`, `src/db/`)
- `src/server/env.ts` — Zod environment validation (supports external Postgres/Supabase or local PGlite fallback).
- `src/server/auth-native.ts`, `src/middleware/auth.ts`, `src/lib/firebase*.ts` — `scrypt` password hashing, HS256 JWT verification, optional Supabase/Firebase token verification, `requireTenantContext`, and `requireRole`.
- `src/db/schema.ts`, `src/db/index.ts`, `src/db/migrate.ts` — 20 Drizzle PostgreSQL tables, dual `pg.Pool` / `@electric-sql/pglite` client with live `Proxy`, `withTenantTransaction`, and SQL migration runner.
- `drizzle/0001_initial_schema.sql`, `drizzle/0002_rls_and_immutability.sql` — Versioned schema, `CHECK` constraints, indexes, `bizmate_app` `FORCE ROW LEVEL SECURITY` policies, and append-only `audit_events` trigger.
- `src/server/ai/` (`types.ts`, `service.ts`, `templates.ts`, `providers/gemini-provider.ts`) & `src/server/ai-orchestrator.ts` — Replaceable `LLMProvider`, `AIServiceRouter` (retries + enforced `timeoutMs`), 5 specialized agents, 7 allowlisted tools, monthly quota guard, `agent_runs` + `agent_tool_calls` logging.
- `src/server/rag.ts` — Hybrid `knowledge_chunks` chunking, optional Gemini embeddings, and `published`-only retrieval.
- `src/server/automation.ts` — HMAC-SHA256 webhook verification (300s replay window), `webhook_receipts` idempotency, `automation_jobs` queue, and delayed-order SLA scanner.
- `src/server/audit.ts`, `src/server/seed-tenant.ts` — Canonical SHA-256 `hashPayload`, secret-redacted `recordAuditEvent`, and pilot store seeding.

## 3. Frontend Modules (`src/components/`, `src/i18n/`, `src/lib/`, `src/types/`)
- `src/components/BrandSystem.tsx` — Official 28-icon SVG system (`BrandIcon`), `BizMateMark`, `CopilotCompanionCard` (dynamic character states), and `CopyChip`.
- `src/components/AuthGate.tsx` — Email/password Sign In & Registration + optional Google Sign-In.
- `src/components/OverviewView.tsx` — Live PostgreSQL KPIs, 7-day trend chart, delays, approvals, and AI executive briefing.
- `src/components/AIWorkspaceView.tsx` — Multi-agent chat, supervised drafts, source citations, and one-click human handoff.
- `src/components/LeadsView.tsx`, `OrdersView.tsx`, `ProductsView.tsx`, `KnowledgeView.tsx`, `ApprovalsView.tsx`, `SettingsView.tsx` — Full CRUD, CSV preview/commit, policy publishing, approval execution/audit log, workspace switcher, RBAC invites, usage meter, and webhook tester.

## 4. Tests & Documentation
- `tests/unit/security-and-ai.test.ts` (7 tests), `tests/integration/bizmate-e2e-api.test.ts` (8 tests), and `tests/e2e/app.spec.ts` (Playwright Chrome E2E across all 8 screens, EN LTR / AR RTL, Dark/Light, 320px mobile).
- `Docs/` (`01`–`06`, `architecture.md`, `database-design.md`, `security-model.md`, `ai-architecture.md`, `testing-strategy.md`, `implementation-plan.md`, `implementation-status.md`, `vercel-deployment.md`, `decisions/ADR-001`–`005`).
- `.github/workflows/ci.yml` — Automated GitHub Actions CI (`typecheck` + `vitest` + `vite build`).
- `BizMate-AI-Brand-Kit/`, `Production & Markiting/`, `bizmate-landing.html`.
