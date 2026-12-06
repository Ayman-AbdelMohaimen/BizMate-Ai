# BizMate AI — Testing & Quality Strategy

**Version:** 1.0 · **Date:** 2026-12-06  
**Goal:** Ensure every security boundary, multi-tenant isolation rule, AI guardrail, approval state transition, and bilingual RTL/LTR workflow is verified by automated tests—never assuming "it compiles" means "it works".

---

## 1. Test Pyramid & Tooling

- **Test Runner:** `Vitest` (fast native TypeScript ESM execution for unit & API integration tests).
- **HTTP / API Testing:** `supertest` against modular Express/Next route handlers with isolated test database/transactions.
- **E2E & Visual/Responsive QA:** `Playwright` (Chromium desktop + 320px/375px mobile viewports, `ar` RTL and `en` LTR, `dark` and `light` themes).
- **Type & Lint Gates:** `tsc --noEmit` (TypeScript strict mode) + ESLint.

---

## 2. Test Suites & Mandatory Coverage

### 2.1 Unit Tests (`tests/unit/`)
- **Validation & Hashing:** `hashPayload` canonical stability (`stableStringify` key-order independence), `redactMetadata` secret stripping, Zod schema validation for products/CSV import/leads/orders/approvals.
- **RBAC Matrix:** Verify every role (`owner`, `admin`, `sales`, `support`, `operations`) against allowed and denied actions.
- **Pricing & Usage Calculations:** `estimateCostUsd`, monthly quota threshold notifications (70%, 85%, 100%), delay-threshold (`delayThresholdHours`) calculation.
- **Prompt Safety:** `sanitizeTemplateValue` strips delimiter breakout tags; `renderPromptTemplate` fails on missing required variables.
- **Approval State Machine:** Valid transitions (`pending` -> `executed` | `rejected` | `expired` | `failed`) and rejection of duplicate execution.

### 2.2 Integration & Security Tests (`tests/integration/`)
- **Multi-Tenant & RLS Isolation (CRITICAL):**
  - Seed Tenant A and Tenant B.
  - Attempt cross-tenant reads/writes via `x-tenant-id` header spoofing -> assert `403` + `cross_tenant_access_denied` audit log.
  - Direct SQL test under `bizmate_app` role with `app.current_tenant_id = A` querying Tenant B's `products`, `orders`, `leads`, `knowledge_sources`, `approval_requests` -> assert `0` rows returned and `WITH CHECK` blocks cross-tenant inserts.
- **Audit Immutability:** Attempt `UPDATE` and `DELETE` on `audit_events` -> assert PostgreSQL trigger raises exception.
- **Approval Idempotency & Integrity:**
  - Concurrent `POST /api/approvals/:id/decide` approve requests -> exactly 1 succeeds (`200`), second gets `409`.
  - Expired approval -> returns `410` and marks `expired`.
  - Mutated `payload_json` -> returns `409` and marks `failed` without mutating order/product.
- **Signed Webhooks:**
  - Valid HMAC-SHA256 + fresh timestamp -> `200`/`201` + `webhook_receipts` row.
  - Tampered signature -> `401` + audit log.
  - Expired timestamp (>300s) -> `401`.
  - Replayed `idempotencyKey` -> blocked without duplicate execution.
- **AI Orchestration (Mocked `LLMProvider`):**
  - Verify `AIServiceRouter` retries transient 429/503 errors, honors `timeoutMs`, enforces tool allowlists, and pauses AI when `automation_paused = true`.

### 2.3 AI Golden Evaluation Suite (`tests/evals/`)
- Automated evaluation script runnable against mocked or live Gemini (`RUN_LIVE_AI_EVAL=true`) testing Arabic & English pricing, stock, policy, out-of-policy refund escalation, lead budget restraint, and prompt injection defense.

### 2.4 End-to-End Workflows (`tests/e2e/`)
1. **Core Happy Path:** Sign in -> create workspace -> import products -> publish return policy -> ask Support Agent price & stock -> ask Sales Agent to capture lead -> request refund -> approve refund as Owner -> verify `audit_events` & Dashboard KPIs update from live DB.
2. **Bilingual & Theme Matrix:** Verify Arabic `dir="rtl"` & English `dir="ltr"`, dark/light theme persistence, zero horizontal overflow at `320px` (`20em`) mobile width, and ≥ `44px` (`2.75em`) touch targets.

---

## 3. Release Gates (Definition of Done)

No Phase is marked `Tested` until:
- `tsc --noEmit` passes with 0 errors.
- All unit + integration + RLS isolation tests pass locally after the final edit.
- `npm run build` succeeds cleanly.
- Green KPI baseline checked (page weight < 1MB, zero unindexed tenant queries, zero `TODO` stubs).
