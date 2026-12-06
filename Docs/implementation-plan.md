# BizMate AI — Dependency-Aware Implementation Plan

**Version:** 1.0 · **Date:** 2026-12-06  
**Objective:** Turn the partial GitHub codebase (`Ayman-AbdelMohaimen/BizMate-Ai`, `65ea9db`) and `Docs/` specifications into a runnable, tested, secure, production-ready multi-tenant SaaS for pilot electronics retailers.

---

## Dependency Graph

```text
[Phase 0+1: Discovery & Architecture] (Current Gate)
   └─> [Owner Confirms ADR-001/002/003]
         └─> [Phase 2: Runnable Foundation, Env, DB Migrations + RLS, Auth]
               ├─> [Phase 3: Complete Core Business Modules & Missing UI Views]
               ├─> [Phase 4: AI Platform Hardening + pgvector RAG + Quota Guard]
               └─> [Phase 5: Approvals Atomicity + Immutable Audit + UI]
                     └─> [Phase 6: Green Code Integrations (pgmq + WhatsApp Adapter + Signed Webhooks)]
                           └─> [Phase 7: Brand Kit / RTL / Dark-Light / Mobile-First em / PWA Polish]
                                 └─> [Phase 8: Automated QA, RLS Security Tests, Golden AI Evals, Build]
                                       └─> [Phase 9: Deployment Runbook & Pilot Readiness]
```

---

## Phase Breakdown & Exit Gates

### Phase 0 & Phase 1 — Discovery & Architecture *(Completed in this milestone)*
- Audited local docs, Brand Kit, and remote GitHub repo (`65ea9db`).
- Produced `architecture.md`, `database-design.md`, `security-model.md`, `ai-architecture.md`, `testing-strategy.md`, `implementation-plan.md`, `implementation-status.md`, `PROJECT_MAP.md`, and `decisions/ADR-001`..`005`.

### Phase 2 — Runnable Project Foundation *(Next Execution Target)*
1. Sync local workspace with `Ayman-AbdelMohaimen/BizMate-Ai` (or initialize clean repo structure per ADR-001 confirmation).
2. Author valid `package.json`, `tsconfig.json` (`strict: true`), `vite.config.ts`, `tailwind.config.ts`, `.env.example` + server-side `env.ts` Zod validator (fail fast on missing `DATABASE_URL`/`SQL_*`, `GEMINI_API_KEY`, `WEBHOOK_SIGNING_SALT`).
3. Create `src/main.tsx` and modular `src/App.tsx` navigation shell with lazy-loaded views (`React.lazy` + `Suspense`) and persistent Dark/Light + AR RTL / EN LTR switching.
4. Generate versioned Drizzle + SQL migrations in `drizzle/` adding `order_items`, `channel_connections`, `lead_stage_history`, `knowledge_chunks` (`pgvector`), `agent_runs`, `agent_tool_calls`, `CHECK` constraints, indexes, PostgreSQL RLS policies, and `audit_events` immutability trigger.
5. Reconcile Auth (`Supabase Auth` or `Firebase` config per ADR-001) and extract `server.ts` into clean domain routers/services without breaking existing API contracts.
- **Gate:** App starts locally (`npm run dev`), DB migrations apply cleanly, `tsc --noEmit` passes, healthcheck verifies DB connectivity.

### Phase 3 — Core Business Modules & Missing Views
1. Implement the 4 missing frontend views (`ProductsView.tsx`, `KnowledgeView.tsx`, `ApprovalsView.tsx`, `SettingsView.tsx`) connected to real endpoints (`server.ts` already implements most backend routes!).
2. Enforce full RBAC matrix (`requireRole`) across all routes (`/api/dashboard/insight`, `/api/audit`, `/api/knowledge`, `/api/leads`, `/api/products`, `/api/orders`).
3. Add `order_items` & `lead_stage_history` tracking and explicit sample-data / freshness banners.
- **Gate:** All 7 product modules work end-to-end against PostgreSQL with zero hardcoded metrics.

### Phase 4 — AI Platform & Hybrid RAG
1. Implement `knowledge_chunks` chunking + `pgvector` embedding pipeline on policy publish/update.
2. Update `lookup_policies` to run hybrid `pgvector` + keyword retrieval scoped strictly to `tenant_id` and `status = 'published'`.
3. Enforce `timeoutMs` via `AbortController` in `AIServiceRouter` and pre-call monthly token budget guard.
4. Persist `agent_runs` and `agent_tool_calls` for observability.
- **Gate:** Golden AI Evaluation suite reaches ≥ 95% pass rate on bilingual AR/EN + prompt-injection cases.

### Phase 5 — Approvals & Audit Hardening
1. Make `/api/approvals/:id/decide` transactionally atomic (`UPDATE ... WHERE status = 'pending'`) to eliminate concurrent double-execution race conditions.
2. Add `ApprovalsView` + `AuditLog` UI with payload diff/hash badge, expiry countdown, and outcome filters.
- **Gate:** Concurrent approval race test, expired-approval test, and payload-tamper test all pass.

### Phase 6 — Green Code Integrations & Automation
1. Implement Supabase `pgmq` background job queue + delayed-order monitor + outbound message worker (per ADR-002).
2. Add public inbound signed webhook gateway `/api/webhooks/inbound/:channel` (HMAC-SHA256 + 300s replay window + `webhook_receipts` idempotency) and WhatsApp adapter boundary (explicitly marked `unconfigured` until BSP credentials exist).
- **Gate:** Duplicate webhook replay test & signature tamper test pass.

### Phase 7 — UI Polish, Brand Kit, Mobile-First & PWA
1. Unify `BizMate-AI-Brand-Kit` CSS tokens & SVG icons (`icons-manifest.json`), Light/Dark contrast audit, Arabic RTL / English LTR verification.
2. Enforce Mobile-First `em` layout, zero overflow at `320px`, `2.75em` touch targets, `manifest.webmanifest` + lightweight `sw.js`.
- **Gate:** Responsive Playwright checks pass on mobile (`320px`) & desktop in `ar`/`en` and `dark`/`light`.

### Phase 8 & 9 — QA, Hardening & Deployment Readiness
1. Run full Vitest unit + integration + RLS cross-tenant isolation suite + Playwright E2E + `npm run build` + `tsc --noEmit`.
2. Finalize `.env.example`, migration runbook, backup/recovery notes, and operational health checks.
