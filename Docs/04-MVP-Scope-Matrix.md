# BizMate AI — MVP Scope Matrix

**Version:** 0.1 · **Status:** Prioritization proposal for pilot validation

## 1. MVP definition

The MVP is the smallest safe product that proves whether electronics retailers can use BizMate AI to answer common customer questions from their own data, capture and follow up leads, surface basic operational exceptions, and keep humans in control of sensitive actions.

**Pilot context from the pitch deck:** 3–5 electronics stores; weeks 1–2 for data/knowledge preparation; weeks 3–6 for supervised Support and Sales use. The scores and estimates below are planning judgments, not measured engineering estimates.

## 2. Scoring model

- User Value (UV): 1–10, higher is better.
- Business Value (BV): 1–10, higher is better.
- Effort (E): 1–10, higher means more work.
- Risk (R): 1–10, higher means greater delivery/operational risk.
- Priority score = `(UV + BV) / (E + R)`.
- Dependencies: L / M / H.

Scores guide sequencing; they do not override security or safety gates. Any tenant isolation, authorization, or approval control is mandatory even if its ratio is modest.

## 3. Feature scoring matrix

| # | Feature | UV | BV | E | R | Dependencies | Score | Proposed bucket |
|---:|---|---:|---:|---:|---:|---|---:|---|
| 1 | Tenant-aware auth, membership, RLS | 10 | 10 | 6 | 9 | H | 1.54 | MUST |
| 2 | Product/inventory/order data import + validation | 9 | 10 | 6 | 7 | H | 1.73 | MUST |
| 3 | Policy/knowledge source management | 9 | 9 | 5 | 6 | M | 1.80 | MUST |
| 4 | Grounded Support Agent for price/stock/policy | 10 | 10 | 7 | 8 | H | 1.33 | MUST |
| 5 | Human handoff / escalation | 9 | 9 | 4 | 4 | M | 2.25 | MUST |
| 6 | Approval workflow + immutable audit events | 9 | 10 | 6 | 8 | H | 1.36 | MUST |
| 7 | Basic lead capture and pipeline | 8 | 9 | 4 | 4 | M | 2.13 | MUST |
| 8 | Basic owner overview | 7 | 8 | 4 | 3 | M | 2.14 | SHOULD |
| 9 | Arabic/English + light/dark | 8 | 7 | 4 | 3 | L | 2.14 | SHOULD (design baseline) |
| 10 | Order delay/exception view | 8 | 8 | 5 | 5 | H | 1.60 | SHOULD |
| 11 | WhatsApp production integration | 9 | 9 | 7 | 8 | H | 1.20 | Pilot dependency / validate provider |
| 12 | Usage and tenant-level cost metering | 7 | 10 | 5 | 5 | M | 1.70 | MUST before paid scale |
| 13 | Analyst Agent advanced insights | 6 | 7 | 6 | 6 | M | 1.08 | COULD |
| 14 | Executive daily briefing | 5 | 6 | 4 | 3 | M | 1.57 | COULD |
| 15 | Multi-branch management | 5 | 7 | 8 | 6 | H | 0.86 | WON'T for initial pilot |
| 16 | Wallet / redeemable credits | 2 | 3 | 9 | 9 | H | 0.28 | WON'T |
| 17 | Full gamification / gaming mode | 3 | 3 | 6 | 5 | M | 0.55 | WON'T pending evidence |
| 18 | Custom foundation model training | 2 | 3 | 10 | 9 | H | 0.26 | WON'T |

## 4. MoSCoW scope

### MUST — pilot core

| Feature | Definition of done |
|---|---|
| Tenant identity and access | Tenant context server-derived; RBAC; RLS and cross-tenant tests pass |
| Data readiness | Import preview, validation, sync timestamp, source freshness, tenant-scoped records |
| Knowledge base | Policies and product knowledge versioned and searchable; failed sources excluded |
| Support Agent | Correctly retrieves price/stock/order/policy facts or escalates; no unsupported factual claim |
| Human handoff | Operator receives transcript, reason, and evidence; automation pauses appropriately |
| Approval + audit | Exact action payload approved; revalidation before execution; complete audit trail |
| Lead capture | Lead created/updated with source, stage, owner, next action; no invented user attributes |

### SHOULD — needed for a useful pilot experience

- Owner overview with real data and clear sample-data labeling.
- Arabic/English, RTL/LTR, dark/light.
- Basic order exception visibility if pilot stores can supply reliable order timestamps/status.
- Integration health indicators and manual fallback.

### COULD — after evidence

- Analyst summaries and recommendations, with facts separated from hypotheses.
- Executive briefing and scheduled digests.
- More advanced reports, multi-channel expansion, additional agents.

### WON'T — not in first pilot

- Stored-value wallet or redeemable credits.
- Full gaming mode, leaderboard, or points economy.
- Multi-branch enterprise configuration unless a pilot proves it is essential.
- Autonomous refunds, price edits, or destructive operations.
- Custom model training.

## 5. Build sequence (relative, not committed estimates)

1. **Foundation:** tenant/auth, RBAC, audit primitives, environment/secret management.
2. **Data readiness:** import/sync contracts, products/inventory/orders, validation and freshness.
3. **Knowledge + Support:** source ingestion, retrieval, deterministic factual fields, evaluation set, escalation.
4. **Governed actions:** approval state machine, payload binding, idempotency, audit and operator UI.
5. **Sales workflow:** lead capture, minimal pipeline, follow-up actions.
6. **Pilot readiness:** overview, bilingual/theme QA, integration monitoring, onboarding and training.

## 6. Release gates

- **Security gate:** no known cross-tenant access path; server-side authorization verified; secrets not exposed to client/LLM/workflow.
- **Accuracy gate:** agreed evaluation questions for product price, stock, delivery, return policy; wrong or unsupported facts fail the test.
- **Approval gate:** sensitive actions cannot execute without a valid, unexpired approval for the exact payload.
- **Reliability gate:** retry/idempotency and dead-letter/manual recovery tested.
- **Pilot gate:** at least one store's data can be onboarded end-to-end; baseline and operator feedback captured.

## 7. Explicit dependencies and assumptions

- Pilot stores provide permissioned access to product, inventory, order, and policy data.
- Channel provider/API access is available; WhatsApp is shown in the pitch deck but not technically specified.
- Model, hosting, database, and automation costs must be measured before final pricing.
- “Green Code” standards and deployment constraints require a separate engineering decision.

## 8. Decision log

| Date | Decision | Rationale | Status |
|---|---|---|---|
| 2026-12-05 | Keep wallet and full gaming mode out of MVP | Not tied to a validated customer job; adds financial and UX complexity | Proposed |
| 2026-12-05 | Keep sensitive actions approval-gated | Explicit product promise in pitch deck | Confirmed in source |
| 2026-12-05 | Start with 3–5 electronics-store pilot | Explicit launch plan in pitch deck | Confirmed in source |
| TBD | Select automation/orchestration approach | n8n is in current deck but user wants alternatives | Open |
