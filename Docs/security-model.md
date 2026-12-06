# BizMate AI — Security Model

**Version:** 1.0 · **Date:** 2026-12-06  
**Scope:** Authentication, Multi-Tenancy, RBAC, Approval Governance, Webhook Security, AI Safety, Secrets & Audit.

---

## 1. Security Invariants (Non-Negotiable)

1. **Server-Derived Tenant Identity:** `tenant_id` is resolved strictly on the server from the verified user's active membership (`memberships`) or verified signed webhook channel binding—never trusted from client request bodies, query params, or LLM tool arguments.
2. **Defense-in-Depth Isolation:** Every tenant-scoped route uses BOTH application middleware (`requireAuth` -> `requireTenantContext` -> `requireRole`) AND PostgreSQL Row Level Security (`FORCE ROW LEVEL SECURITY` with non-superuser runtime DB role).
3. **Human-Gated High-Impact Mutations:** AI agents can only *propose* sensitive actions (`refund_order`, `cancel_order`, `price_change`, `delete_record`). Execution happens only after an authorized `owner`/`admin` approves, with SHA-256 payload revalidation, expiry check, precondition check, and atomic idempotency.
4. **Zero Secrets in Client / Prompts / Logs:** `GEMINI_API_KEY`, DB credentials, service-role keys, and `WEBHOOK_SIGNING_SALT` reside exclusively on the server; `redactMetadata` strips sensitive keys before audit storage.

---

## 2. Authentication & Session Boundary

- **Current GitHub Baseline (`src/middleware/auth.ts`):** Verifies Firebase ID token (`Authorization: Bearer <token>`) via `firebase-admin`, upserts `users` row, and attaches `req.authUser`.
  - *Identified Gap:* Imports `../../firebase-applet-config.json` (missing from repo) and does not yet support Supabase Auth.
- **Production Requirement:**
  - Validate JWT/session strictly server-side with fail-closed behavior (`401` on missing/expired/invalid token).
  - Support Supabase Auth (or explicit transitional Firebase adapter per [ADR-001](./decisions/ADR-001-stack-reconciliation.md)) without exposing privileged admin/service-role keys to browser bundles.
  - Enforce HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, strict CORS allowlist).

---

## 3. Role-Based Access Control (RBAC) Matrix

| Capability | `owner` | `admin` | `sales` | `support` | `operations` |
|---|---|---|---|---|---|
| View Overview & KPIs | Yes | Yes | Yes | Yes | Yes |
| Generate AI Executive Briefing | Yes | Yes | No | No | No |
| View Products & Inventory | Yes | Yes | Yes | Yes | Yes |
| Create / Import Products & Stock | Yes | Yes | No | No | Yes |
| Request Price Change | Yes | Yes | No | No | Yes |
| View Orders & Delays | Yes | Yes | Yes | Yes | Yes |
| Update Order Status | Yes | Yes | No | No | Yes |
| Request Refund / Cancel Order | Yes | Yes | No | Yes | Yes |
| View & Manage Leads (CRM) | Yes | Yes | Yes | Yes | No |
| Chat / AI Drafts / Escalate | Yes | Yes | Yes | Yes | Yes |
| Publish / Edit Knowledge Base | Yes | Yes | No | No | No |
| Approve / Reject Sensitive Actions | Yes | Yes | No | No | No |
| View Audit Log | Yes | Yes | No | No | No |
| Manage Team / Roles / Webhooks | Yes | Yes | No | No | No |

*Note on existing `server.ts` gaps to fix in Phase 2:* Enforce `requireRole` on `/api/dashboard/insight`, `/api/audit`, `/api/knowledge` writes, and `/api/leads` writes so least-privilege matches this matrix.

---

## 4. Approval Lifecycle & Tamper Protection

1. **Proposal:** Creates `approval_requests` row with canonical JSON (`stableStringify`) -> `payload_hash` (SHA-256), unique `idempotency_key`, `expires_at`, `status = 'pending'`.
2. **Decision (`/api/approvals/:id/decide`):**
   - Requires `owner` or `admin`.
   - Atomic transition: `UPDATE approval_requests SET status = 'executing' ... WHERE id = $1 AND tenant_id = $2 AND status = 'pending'` (prevents race-condition double execution!).
   - Rejects if `expires_at < now()` -> marks `expired` + logs `approval_expired`.
   - Recomputes `hashPayload(JSON.parse(payloadJson))` and compares using constant-time check against `payloadHash`; mismatch marks `failed` + logs `approval_hash_mismatch`.
   - Executes target mutation inside the same DB transaction (`orders` / `products`), marks `executed`, and writes `audit_events`.

---

## 5. Inbound Webhook & Automation Security

1. **HMAC-SHA256 Signature:** Signed over `${timestamp}.${rawBody}` using tenant-specific derived secret (`X-BizMate-Signature`, `X-BizMate-Timestamp`). Verified via `crypto.timingSafeEqual`.
2. **Replay Window:** Reject requests where `|now - timestamp| > 300` seconds.
3. **Idempotency:** Insert/check `(tenant_id, idempotency_key)` in `webhook_receipts` before processing; duplicate deliveries return `409` / idempotent `200` no-op without re-running AI or mutating records.
4. **Secret Management:** `WEBHOOK_SIGNING_SALT` MUST be required via validated env config in production (remove `|| crypto.randomBytes(32)` fallback in `server.ts` line 1834, which breaks signature stability across restarts!).

---

## 6. AI Security & Prompt Injection Defenses

- Wrap customer/untrusted inputs in `<untrusted_input>` delimiters and sanitize breakout tags (`sanitizeTemplateValue`).
- Enforce tool allowlists (`AGENT_ALLOWED_TOOLS[role]`) and Zod argument schemas **in application code**, never trusting LLM parameters for `tenantId` or authorization.
- Run rate limiting per user/tenant on AI & webhook endpoints (`express-rate-limit` or sliding-window store) and enforce monthly token budgets before calling the LLM provider.
- Audit every tool call (`agent_tool_calls` + `audit_events`) with redacted metadata.
