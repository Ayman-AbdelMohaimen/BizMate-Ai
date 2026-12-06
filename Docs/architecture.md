# BizMate AI — System Architecture (Phase 1)

**Version:** 1.0 · **Date:** 2026-12-06 · **Status:** Phase 1 Architecture Baseline  
**Sources:** `Docs/01`–`06`, `BIZMATE AI — FULL CONTEXT & PRODUCTION ENGINEERING EXECUTION PROMPT.md`, `BizMate Ai.txt`, `BizMate-AI-Brand-Kit/`, and GitHub repository `Ayman-AbdelMohaimen/BizMate-Ai` (`commit 65ea9db`).

---

## 1. Phase 0 Discovery Summary — Where the Project Stands

### 1.1 Local Workspace (`F:\CV\A Cast\BizMate`)
- **Documentation & Brand Assets:** Complete product discovery (`01-UX-Design-System.md`, `02-BRD.md`, `03-PRD.md`, `04-MVP-Scope-Matrix.md`, `05-SaaS-Pricing-Calculator.md`, `06-90-Day-GTM-Planner.md`), full execution prompt, `BizMate-AI-Brand-Kit` (28 custom SVG icons, logos, CSS/Tailwind/JSON tokens), `bizmate-landing.html`, and `Production & Markiting/bizmate-hub.html`.
- **Source Code Locally:** None yet; local directory is not yet a git repository.

### 1.2 Remote GitHub Repository (`Ayman-AbdelMohaimen/BizMate-Ai`, `65ea9db`)
An initial AI Studio build exists on GitHub (~8,888 lines across 39 files) with meaningful backend and partial UI implementation, **but it is currently non-runnable**:

| Layer | Existing Implementation (`65ea9db`) | Missing / Broken / Divergent |
|---|---|---|
| **Runtime & Build** | `index.html`, `metadata.json`, `server.ts` (Express + Vite middleware) | `package.json` is **0 bytes**; missing `vite.config.ts`, `tsconfig.json`, `tailwind.config.*`, `src/main.tsx`, `src/App.tsx`, `.env.example` |
| **Database** | `src/db/schema.ts` (14 Drizzle PostgreSQL tables), `src/db/index.ts`, `src/db/drizzle.config.ts`, `src/server/seed-tenant.ts` | Missing `drizzle/` migrations, PostgreSQL **RLS policies**, **`pgvector`** embeddings (`knowledge_chunks`), `order_items`, `agent_runs`, `agent_tool_calls`, `channel_connections`; uses raw `SQL_HOST` instead of Supabase pooled connection |
| **Auth & Tenancy** | `src/middleware/auth.ts` (`requireAuth`, `requireTenantContext`, `requireRole`) + `src/lib/firebase*.ts` | Uses **Firebase Auth** (missing `firebase-applet-config.json`) instead of **Supabase Auth** specified in `Docs/` |
| **API & Business Logic** | `server.ts` (35+ endpoints for Auth, Tenants, Dashboard, Products/Import, Orders, Leads, Knowledge, Conversations, Approvals, Audit, Settings, Signed Webhooks) | Monolithic 1,984-line `server.ts` needs modular extraction; rate limiting & structured request logging missing; `/api/webhooks/simulate-signed` is a test endpoint, not an external inbound webhook gateway |
| **AI Platform** | `src/server/ai/types.ts`, `service.ts` (`AIServiceRouter`), `templates.ts`, `providers/gemini-provider.ts`, `src/server/ai-orchestrator.ts` (5 agents, 7 tools) | `lookup_policies` uses substring/`ILIKE` matching instead of hybrid `pgvector` + SQL; no per-tenant monthly token quota enforcement before LLM calls; no Golden Evaluation suite |
| **Frontend UI** | `AuthGate.tsx`, `OverviewView.tsx`, `AIWorkspaceView.tsx`, `LeadsView.tsx`, `OrdersView.tsx`, `src/i18n/translations.ts`, `src/lib/api.ts`, `src/types/bizmate.ts` | Missing `src/App.tsx` shell and 4 views: `ProductsView`, `KnowledgeView`, `ApprovalsView`, `SettingsView`; Brand Kit tokens (`#060714` / `#7C3AED` / `#22D3EE`) not yet unified with `index.html` (`#0B1020` / `#10B981`); no PWA manifest/SW |
| **QA & Tests** | None | Zero unit, integration, RLS isolation, or E2E tests |

---

## 2. Target Architecture & Module Boundaries

Per the Execution Prompt (§8, §19) and Green Code principles (Simplicity First, Strict Separation of Concerns, No Micro-files, Zero Bloat), BizMate AI is designed as a **modular monolith**—avoiding unnecessary microservices while enforcing hard domain and security boundaries.

```text
+-----------------------------------------------------------------------+
|                        CLIENT LAYER (Web + PWA)                       |
|  Bilingual RTL/LTR (ar/en) · Dark/Light Themes · Mobile-First (em)    |
|  7 Modules: Overview | AI Workspace | CRM & Leads | Operations |      |
|             Automation | Approvals & Audit | Settings & Billing       |
+-----------------------------------+-----------------------------------+
                                    | HTTPS (Session Cookie / Bearer JWT)
                                    v
+-----------------------------------------------------------------------+
|                    APPLICATION & SECURITY BOUNDARY                    |
|  1. Auth Verification (Supabase Auth / Transition Adapter)            |
|  2. Server-Derived Tenant Context (Membership Lookup — Never Trust    |
|     Client/LLM-Supplied tenantId or role)                             |
|  3. RBAC Gate + Rate Limiter + Zod Input Validation                   |
+-----------------------------------+-----------------------------------+
                                    |
          +-------------------------+-------------------------+
          v                         v                         v
+-------------------+   +-----------------------+   +-------------------+
|  BUSINESS MODULES |   |   CENTRAL AI RUNTIME  |   | INBOUND/OUTBOUND  |
|  - Catalog/Stock  |   |   - AIServiceRouter   |   | AUTOMATION &      |
|  - Orders/Delays  |   |   - 5 Agents + Tools  |   | INTEGRATIONS      |
|  - CRM / Leads    |   |   - Hybrid RAG        |   | - Signed Webhooks |
|  - Knowledge Base |   |   - Usage & Cost Cap  |   | - Native Adapters |
|  - Approvals Gate |   |   - Human Escalation  |   | - Supabase Queues |
|  - Audit Service  |   |                       |   | - Optional n8n    |
+---------+---------+   +-----------+-----------+   +---------+---------+
          |                         |                         |
          +-------------------------+-------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|                  DATA & ISOLATION LAYER (PostgreSQL)                  |
|  Supabase PostgreSQL + pgvector + Row Level Security (RLS)            |
|  Append-Only Audit Logs · Idempotency Keys · Tenant-Scoped Indexes    |
+-----------------------------------------------------------------------+
```

### 2.1 Cohesive Module Structure
To satisfy both Next.js/Modular Monolith maintainability and Green Code's *No Micro-files* rule, backend domains live in cohesive modules rather than one giant `server.ts` or dozens of tiny 5-line files:

- **`core/auth/`** — Session verification, `requireTenantContext`, RBAC permission matrix (`owner`, `admin`, `sales`, `support`, `operations`), audit logging on denials.
- **`core/db/`** — Connection pool, Drizzle schema, SQL migrations (including RLS & `pgvector`), tenant-scoped query helpers (`withTenantTransaction` setting `app.current_tenant_id`).
- **`modules/catalog/`** — Products, categories, inventory snapshots, CSV/JSON import preview + validation + atomic commit, freshness timestamps.
- **`modules/orders/`** — Orders, order items, configurable delay-threshold exception detection, status lifecycle.
- **`modules/crm/`** — Customers, leads, stage transitions (`new` → `qualified` → `offer` → `won` | `lost`), stage history, next-action tracking.
- **`modules/knowledge/`** — Versioned policies/FAQs, publication lifecycle (`draft` → `published` → `archived`), chunking + `pgvector` embeddings.
- **`modules/approvals/`** — Sensitive-action proposals (`refund_order`, `cancel_order`, `price_change`, `delete_record`), canonical SHA-256 payload hash binding, expiry, idempotent single-execution gate, immutable audit events.
- **`modules/ai/`** — `LLMProvider` interface, `GeminiLLMProvider`, `AIServiceRouter`, prompt templates with delimiter sanitization, tool registry, hybrid RAG retriever, token/cost metering, quota guard.
- **`modules/integrations/`** — HMAC-SHA256 signed webhook gateway, timestamp replay window, `webhook_receipts` idempotency, native WhatsApp adapter, Supabase Queue (`pgmq`) job dispatch, optional n8n webhook bridge.
- **`modules/reporting/`** — Live DB KPI aggregation, CSV export (role-restricted), AI Analyst/Executive briefing generator (facts strictly separated from AI hypotheses).

---

## 3. Core Data & Request Flows

### 3.1 Customer Inquiry Flow (Web Chat or WhatsApp)
1. Inbound event arrives via authenticated UI (`/api/conversations/:id/message`) or signed webhook (`/api/webhooks/inbound/:provider`).
2. Gateway verifies signature + replay timestamp + idempotency key (`webhook_receipts`) and resolves `tenant_id` server-side from the channel connection / authenticated membership.
3. Conversation checks `automation_paused`. If `true` (human handoff active), message is stored and routed to human inbox without AI auto-reply.
4. Orchestrator checks monthly tenant token quota (`usage_records` vs `tenants.monthly_token_limit`).
5. Selected agent runs with strictly allowlisted tools:
   - Structured facts (price, stock, order status) -> deterministic SQL queries.
   - Store policies/FAQs -> `pgvector` semantic + keyword retrieval over `published` tenant chunks only.
6. If action is sensitive (`refund_order`, `cancel_order`, `price_change`), tool creates an `approval_requests` row (`pending`) and NEVER mutates the target record directly.
7. Reply is tagged (`verified_data`, `policy_source`, `ai_suggestion`, or `needs_human_review`) with source citations; in supervised mode it saves as `ai_draft` awaiting operator confirmation.
8. Usage tokens, estimated cost, tool calls, and audit events are persisted.

### 3.2 Sensitive Action Approval Flow
1. Agent or operator proposes sensitive action -> backend validates payload schema and target ownership -> computes canonical `payload_hash` (SHA-256) and `idempotency_key` -> inserts `approval_requests` (`status = 'pending'`, `expires_at = now() + 24h`).
2. Authorized reviewer (`owner` or `admin`) submits `approve` or `reject`.
3. Backend atomically locks the row (`WHERE id = $1 AND tenant_id = $2 AND status = 'pending'`), checks expiry, verifies `recomputedHash === apr.payloadHash`, rechecks business preconditions (e.g., order not already refunded), executes the mutation inside the same DB transaction, marks approval `executed`, and writes an append-only `audit_events` row.

---

## 4. Documented Conflicts & Decisions Index

All identified conflicts between documentation, brand assets, and existing GitHub code are recorded as Architecture Decision Records in `Docs/decisions/`:

| ADR | Topic | Status | Summary |
|---|---|---|---|
| [ADR-001](./decisions/ADR-001-stack-reconciliation.md) | Stack Reconciliation | **Accepted** | Preserved & completed Express+Vite+Drizzle codebase with dual Postgres/PGlite + RLS + native/Supabase/Firebase auth |
| [ADR-002](./decisions/ADR-002-automation-green-code-alternatives.md) | Automation & Green Code | **Accepted** | Native Adapters + PostgreSQL `automation_jobs` queue as core; signed webhook bridge optional (no mandatory n8n) |
| [ADR-003](./decisions/ADR-003-design-system-reconciliation.md) | Design System Tokens | **Accepted** | Calm Command Center operational surfaces + Brand Kit accents (`#7C3AED` / `#22D3EE` / `#10B981`) + PWA |
| [ADR-004](./decisions/ADR-004-gaming-mode-and-wallet-scope.md) | Gaming Mode / Wallet | **Accepted** | Excluded stored-value wallet/gaming economy from MVP; implemented non-monetary AI Usage Allowance meter |
| [ADR-005](./decisions/ADR-005-llm-provider-and-hybrid-rag.md) | LLM & Hybrid RAG | **Accepted** | Replaceable `LLMProvider` (`GeminiLLMProvider` default) + deterministic SQL + hybrid `knowledge_chunks` RAG |

---

## 5. API Contract Baseline (Reconciled with `server.ts`)

| Domain | Endpoints | Auth & RBAC |
|---|---|---|
| **Health** | `GET /api/health` | Public (returns `{ status, db }` without secrets) |
| **Auth & Tenants** | `GET /api/auth/me`, `PATCH /api/auth/preferences`, `POST /api/tenants` | Authenticated user |
| **Dashboard & Reports** | `GET /api/dashboard`, `POST /api/dashboard/insight` | Tenant member; insight restricted per role |
| **Products & Inventory** | `GET/POST /api/products`, `POST /api/products/import-preview`, `POST /api/products/import-commit`, `POST /api/products/:id/request-price-change` | Read: all roles; Write/Import: `owner, admin, operations` |
| **Orders** | `GET/POST /api/orders`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/request-sensitive-action` | Read: all; Status update: `owner, admin, operations` |
| **CRM & Leads** | `GET/POST /api/leads`, `PATCH /api/leads/:id`, `GET /api/customers` | Read: all; Write: `owner, admin, sales, support` |
| **Knowledge Base** | `GET/POST /api/knowledge`, `PATCH /api/knowledge/:id` | Read: all; Publish/Edit: `owner, admin` |
| **AI Conversations** | `GET/POST /api/conversations`, `GET /api/conversations/:id/messages`, `POST /api/conversations/:id/message`, `POST /api/conversations/:id/draft/:messageId/send`, `POST /api/conversations/:id/escalate`, `POST /api/conversations/:id/resume` | Tenant member (`support, sales, admin, owner`) |
| **Approvals & Audit** | `GET /api/approvals`, `POST /api/approvals/:id/decide`, `GET /api/audit` | Decide: `owner, admin` only; Audit read: `owner, admin` |
| **Settings & Webhooks** | `GET /api/settings/overview`, `POST /api/settings/team/invite`, `PATCH /api/settings/team/:id/role`, `POST /api/webhooks/inbound/:channel` | Admin/Owner only (inbound webhook uses HMAC signature) |
