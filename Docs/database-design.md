# BizMate AI — Database Design (PostgreSQL + pgvector + RLS)

**Version:** 1.0 · **Date:** 2026-12-06  
**Baseline:** Extends the 14 Drizzle tables already defined in `Ayman-AbdelMohaimen/BizMate-Ai` (`src/db/schema.ts`) to meet all `Docs/03-PRD.md`, Prompt §9, `pgvector` RAG, and PostgreSQL RLS requirements.

---

## 1. Entity Mapping (PRD Conceptual → Physical SQL Tables)

| PRD / Prompt Concept | Physical Table | Current Status (`65ea9db`) | Phase 2 Action |
|---|---|---|---|
| `User` / `Profile` | `users` | Exists in `schema.ts` | Align `uid` with Supabase `auth.users.id` (or transitional Firebase UID) |
| `Tenant` / `Organization` | `tenants` | Exists in `schema.ts` | Add `timezone`, `subscription_status`, `updated_at` |
| `Membership` / `Role` | `memberships` | Exists in `schema.ts` | Add `UNIQUE(tenant_id, invited_email)` & role `CHECK` constraint |
| `Store` / `ChannelConnection` | `channel_connections` | **Missing** | **Add** for WhatsApp/Web channel mapping & secret key rotation |
| `Product` / `Category` / `Inventory` | `products` | Exists in `schema.ts` | Add `category_slug`, non-negative `CHECK (price >= 0 AND stock_qty >= 0)` |
| `Customer` | `customers` | Exists in `schema.ts` | Add `UNIQUE(tenant_id, phone)` partial index when non-empty |
| `Order` & `OrderItem` | `orders` + `order_items` | `orders` exists; `order_items` **missing** | **Add** `order_items` for multi-line orders while keeping summary columns compatible |
| `Lead` & `LeadStageHistory` | `leads` + `lead_stage_history` | `leads` exists; history **missing** | **Add** `lead_stage_history` for FR-D02 auditable stage transitions |
| `KnowledgeSource` & `KnowledgeChunk` | `knowledge_sources` + `knowledge_chunks` | `knowledge_sources` exists; chunks **missing** | **Add** `knowledge_chunks` with `embedding vector(768)` + `HNSW` index + `tsvector` |
| `Conversation` & `Message` | `conversations` + `messages` | Both exist in `schema.ts` | Add `external_thread_id` index for WhatsApp mapping |
| `AgentRun` & `ToolInvocation` | `agent_runs` + `agent_tool_calls` | **Missing** | **Add** for observability, latency, and tool debugging (Prompt §9/§14) |
| `ApprovalRequest` | `approval_requests` | Exists in `schema.ts` | Add `executed_at`, `execution_error`, `CHECK` on status |
| `AuditEvent` | `audit_logs` (`audit_events`) | Exists as `audit_events` | Add append-only DB trigger preventing `UPDATE`/`DELETE` |
| `UsageRecord` | `usage_records` | Exists in `schema.ts` | Add `(tenant_id, created_at)` index for monthly quota rollup |
| `WebhookEvent` | `webhook_receipts` | Exists in `schema.ts` | Scope uniqueness to `(tenant_id, idempotency_key)` |

---

## 2. Entity-Relationship Overview

```text
users 1---* memberships *---1 tenants
                               |
     +-------------------------+-------------------------+
     |                         |                         |
     v                         v                         v
products                  customers                 knowledge_sources
  |  (1..n)                 |  (1..n)                    | (1..n)
  v                         v                            v
order_items *---1 orders   leads ---> lead_stage_history knowledge_chunks (vector)
                    |
                    v
conversations *---1 customers
  | (1..n)
  v
messages <--- agent_runs ---> agent_tool_calls

tenants ---* approval_requests
tenants ---* audit_events (append-only)
tenants ---* usage_records
tenants ---* channel_connections
tenants ---* webhook_receipts
```

---

## 3. Key Constraints & Indexes (Zero `SELECT *`, Zero Full-Table Scans)

### 3.1 Referential Integrity & Tenant Safety
- Every tenant-owned table has `tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`.
- Composite foreign keys or application+RLS guards ensure a child row (e.g., `messages.conversation_id`, `order_items.product_id`) **cannot** reference a parent belonging to a different `tenant_id`.
- Financial amounts (`price`, `total_amount`, `budget`) are stored as integer minor/whole currency units (e.g., EGP) or `NUMERIC(12,2)` consistently—keep `INTEGER` for compatibility with existing `schema.ts` and validate non-negative `CHECK` constraints:
  - `products`: `CHECK (price >= 0 AND stock_qty >= 0 AND reorder_point >= 0)`
  - `orders`: `CHECK (quantity > 0 AND total_amount >= 0)`
  - `approval_requests`: `CHECK (status IN ('pending','approved','rejected','expired','executed','failed'))`
  - `leads`: `CHECK (stage IN ('new','qualified','offer','won','lost'))`

### 3.2 Mandatory Indexes
- `idx_products_tenant_active` on `products (tenant_id, is_active)`
- `idx_orders_tenant_status_ordered` on `orders (tenant_id, status, ordered_at DESC)` — powers delayed-order queries without full scans
- `idx_leads_tenant_stage` on `leads (tenant_id, stage, updated_at DESC)`
- `idx_approvals_tenant_status` on `approval_requests (tenant_id, status, created_at DESC)`
- `idx_audit_tenant_created` on `audit_events (tenant_id, created_at DESC)`
- `idx_usage_tenant_month` on `usage_records (tenant_id, created_at DESC)`
- `idx_kb_chunks_embedding` on `knowledge_chunks USING hnsw (embedding vector_cosine_ops)` (when `pgvector` is enabled) + `idx_kb_chunks_tenant_published` on `knowledge_chunks (tenant_id, status)`

---

## 4. Row Level Security (RLS) Design

RLS acts as **defense-in-depth** underneath application authorization:

1. **Session Context Setting:** For every authenticated tenant-scoped request, the DB helper opens a transaction or pooled session wrapper that executes:
   ```sql
   SELECT set_config('app.current_tenant_id', $1::text, true);
   SELECT set_config('app.current_user_id', $2::text, true);
   ```
   *(If migrating to direct Supabase Auth JWTs, policies also support `auth.uid()` membership lookup.)*

2. **Standard Tenant Policy Pattern (applied to all tenant-owned tables):**
   ```sql
   ALTER TABLE products ENABLE ROW LEVEL SECURITY;
   ALTER TABLE products FORCE ROW LEVEL SECURITY;

   CREATE POLICY tenant_isolation_products ON products
     USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer)
     WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer);
   ```
   Notice: if `app.current_tenant_id` is unset (`NULL` or `''`), `tenant_id = NULL` evaluates to `UNKNOWN` (false), **failing closed** by default!

3. **Append-Only Protection on `audit_events`:**
   ```sql
   CREATE OR REPLACE FUNCTION prevent_audit_mutation() RETURNS TRIGGER AS $$
   BEGIN
     RAISE EXCEPTION 'audit_events is append-only; UPDATE and DELETE are prohibited';
   END;
   $$ LANGUAGE plpgsql;

   CREATE TRIGGER trg_audit_events_immutable
     BEFORE UPDATE OR DELETE ON audit_events
     FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();
   ```

4. **Application Role Separation:**
   - Application runtime connects as a **non-superuser** role (`bizmate_app`) without `BYPASSRLS`, ensuring RLS is genuinely enforced even against application bugs.
   - Migrations run under an administrative migration role (`SQL_ADMIN_USER` / Supabase migration runner).

---

## 5. Migration Strategy

1. **Migration Tooling:** Drizzle Kit (`drizzle-kit generate` / `drizzle-kit migrate`) plus custom SQL migration files in `drizzle/` for:
   - `0001_initial_schema.sql` (existing 14 tables + new tables `channel_connections`, `order_items`, `lead_stage_history`, `knowledge_chunks`, `agent_runs`, `agent_tool_calls`)
   - `0002_pgvector_and_indexes.sql` (`CREATE EXTENSION IF NOT EXISTS vector;` + HNSW/composite indexes + `CHECK` constraints)
   - `0003_rls_and_audit_immutability.sql` (`ENABLE/FORCE ROW LEVEL SECURITY` + tenant policies + `trg_audit_events_immutable`)
2. **Idempotent Seeding:** Keep `src/server/seed-tenant.ts` clearly flagged with `is_sample_data = true` so pilot demo workspaces are never confused with production store data.
