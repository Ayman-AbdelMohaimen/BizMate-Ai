# BizMate AI — Business Requirements Document (BRD)

**Version:** 0.1 · **Status:** Draft for stakeholder validation · **Date:** 2026-12-05

## 1. Executive summary

BizMate AI is positioned in the supplied pitch deck as an AI business assistant for small and medium-sized businesses, initially targeting electronics retailers. It brings customer conversations, sales leads, orders, products/inventory, and reports into one operational workspace. Specialized AI agents use connected business data and policies to support Support, Sales, Operations, Analyst, and Executive workflows. Sensitive actions remain under human approval, with tenant isolation, role-based access, and audit logging as trust foundations.

The immediate commercial validation path in the deck is a pilot with **3–5 electronics stores**. The deck proposes preparing store data and a knowledge base in weeks 1–2, operating Support and Sales with store staff in weeks 3–6, then improving the product before broader package launch.

## 2. Business context and problem

The deck identifies three customer problems:

- Slow replies: customers ask about price and availability outside staff coverage.
- Fragmented data: orders, inventory, and customer information are spread across spreadsheets, WhatsApp, and separate records.
- Decisions by guesswork: owners lack a clear daily view of sales and delayed orders.

**Opportunity:** reduce manual response and coordination work while improving lead follow-up and operational visibility—without allowing AI to invent commercial facts or execute sensitive changes autonomously.

## 3. Business objectives

Targets below are proposed pilot targets, not historical results. Baselines must be measured in each pilot store before setting final thresholds.

| ID | Objective | KPI / measurement | Proposed pilot target |
|---|---|---|---|
| BO-01 | Improve response speed | Median first-response time vs. baseline | 30% improvement |
| BO-02 | Improve inquiry handling | Share of eligible inquiries resolved without manual lookup | Establish baseline; target after week 2 |
| BO-03 | Improve lead follow-up | Qualified leads with a recorded next action | ≥90% |
| BO-04 | Improve operational visibility | Delayed orders surfaced in the workspace | 100% of connected delayed orders |
| BO-05 | Protect customer/store data | Cross-tenant access test failures | 0 |
| BO-06 | Maintain human control | Sensitive actions executed without valid approval | 0 |
| BO-07 | Validate willingness to pay | Pilot stores willing to continue on a paid plan | Validate with 3–5 stores; no assumed conversion |

## 4. Stakeholders

| Stakeholder | Interest / responsibility |
|---|---|
| Product owner / founder | Business outcomes, scope, prioritization, pricing decisions |
| Store owner / workspace admin | Store setup, team access, approvals, operational oversight |
| Sales operator | Lead qualification and follow-up |
| Support operator | Customer response and escalation |
| Operations operator | Order and inventory exceptions |
| Engineering / security | Multi-tenancy, integrations, reliability, auditability |
| Pilot store champion | Data readiness, training, feedback, baseline metrics |

## 5. Scope

### In scope for pilot/MVP

- Tenant-aware workspace and authentication.
- Store/product/inventory/order/customer data connection or controlled import (specific connectors TBD).
- Knowledge sources for product facts and store policies.
- Support Agent for grounded product, price, stock, delivery, and policy responses.
- Human handoff for uncertainty, missing data, out-of-policy requests, and sensitive actions.
- Basic lead capture and qualification with next-action tracking.
- Basic orders and operational exception visibility.
- Approval queue for defined sensitive operations.
- Audit events for AI tool calls and consequential user actions.
- Basic overview metrics and pilot measurement.
- Arabic/English and light/dark modes as experience requirements from the text brief.

### Out of scope until validated

- Full autonomous refund execution or automatic price modification.
- Wallet, stored credits, or redeemable gaming economy.
- Multi-branch enterprise administration unless a pilot requires it.
- Custom model training or a proprietary foundation model.
- Broad ERP replacement, accounting, fulfillment, or payment processing.
- Advanced forecasting and complex BI beyond useful pilot reports.
- Full gamification layer.

## 6. Business requirements

| ID | Requirement | Priority | Business rationale |
|---|---|---|---|
| BR-001 | Each store must have an isolated workspace and data boundary | Must | Customer trust and SaaS tenancy |
| BR-002 | Store facts (price, stock, order status) must be retrieved from connected data, not invented by the LLM | Must | Commercial accuracy |
| BR-003 | Store policies must be available as versioned knowledge sources | Must | Consistent policy responses |
| BR-004 | Support workflows must answer in Arabic and English | Must | Customer reach |
| BR-005 | Uncertain, missing, or out-of-policy cases must be handed to a human | Must | Risk control |
| BR-006 | Refunds, price changes, cancellations/deletions, and other configured sensitive actions require approval | Must | Human governance |
| BR-007 | Every AI tool call and consequential action must be auditable | Must | Traceability |
| BR-008 | Sales inquiries can be captured and moved through a simple pipeline | Must | Revenue follow-up |
| BR-009 | Operators can view orders and identify delayed/exception cases | Should | Operational efficiency |
| BR-010 | Owner can view basic sales/order/lead and AI activity summaries | Should | Decision support |
| BR-011 | Users can switch Arabic/English and light/dark appearance | Should | Usability and adoption |
| BR-012 | Usage and cost can be attributed to a tenant | Must | Sustainable SaaS pricing |

## 7. Business rules

1. A response about a product price, stock quantity, order state, or store policy must cite a connected source or be marked unavailable/needs review.
2. AI agents do not receive unrestricted database or external-system credentials.
3. Approval is bound to a specific tenant, actor, action, resource, and payload/version. A stale approval must not authorize a changed payload.
4. Approval does not itself guarantee execution; the backend rechecks permissions, current state, and idempotency before acting.
5. Rejected, expired, and failed approvals remain visible in the audit history.
6. Tenant identity is derived from authenticated server-side context, never trusted from a client-supplied webhook payload.
7. Usage is metered by tenant and by relevant cost driver (e.g., model tokens, messages, executions, storage) before packaging is finalized.

## 8. Success measures

| Measure | Definition | Collection method |
|---|---|---|
| First response time | Inbound message to first meaningful response | Channel event timestamps |
| Resolution / containment | Eligible conversations resolved without human intervention | Conversation disposition |
| Escalation rate | Conversations handed to staff / eligible conversations | Handoff events |
| Lead follow-up coverage | Leads with owner and next action | CRM records |
| Lead conversion | Converted leads / qualified leads | CRM stage history |
| Delayed-order detection | Connected delayed orders surfaced | Order sync vs. exception queue |
| AI factual correction rate | Responses corrected due to wrong/missing facts | Operator feedback and QA |
| Approval safety | Sensitive actions without valid approval | Audit/security tests |
| Gross margin per tenant | Revenue less variable tenant-level service costs | Billing + usage ledger |

## 9. Constraints and assumptions

### Confirmed from supplied material

- Product name in pitch deck: BizMate AI.
- Initial market in deck: electronics stores.
- Five agent roles: Support, Sales, Operations, Analyst, Executive.
- Proposed stack: Next.js, TypeScript, Tailwind, shadcn/ui; Supabase PostgreSQL/Auth/pgvector; Gemini through a replaceable LLM provider.
- Automation currently shown as n8n via signed webhooks.
- Pilot target: 3–5 electronics stores.

### Assumptions requiring validation

- Pilot stores can provide usable product, inventory, order, and policy data.
- WhatsApp is a priority channel; provider and API access are not specified.
- The initial geography, supported currency, legal entity, data residency, and privacy obligations are not specified.
- Exact volume, token usage, model pricing, hosting costs, staffing costs, and customer willingness to pay are unknown.
- The requested “Green Code” engineering standards or platform constraints have not been provided as a formal document.

## 10. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Wrong price/stock answer | High | Server-side fact retrieval, freshness checks, deterministic rendering for critical fields, evaluation suite |
| Cross-tenant data leakage | Critical | RLS, tenant-scoped service layer, adversarial isolation tests, tenant-aware cache keys |
| Webhook replay/spoofing | High | HMAC signatures, timestamp/nonce, replay window, idempotency, secret rotation |
| Automation outage | Medium/High | Durable queue, retries with limits, dead-letter handling, manual fallback |
| Model/provider outage or price change | Medium | Provider abstraction, budget caps, fallback response, usage metering |
| Low-quality source data | High | Data readiness checklist, import validation, source freshness indicators |
| Scope expansion | High | MVP matrix and change-control log |
| Pilot sample too small | Medium | Qualitative interviews plus per-store baselines; avoid broad market claims |

## 11. High-level timeline

| Phase | Window | Deliverables |
|---|---|---|
| Discovery & readiness | Weeks 1–2 | 3–5 pilot candidates, data audit, knowledge base, baseline metrics |
| Supervised pilot | Weeks 3–6 | Support and Sales workflows used alongside staff, feedback and safety logs |
| Evaluation & hardening | Weeks 7–10 | Fixes, cost model, security tests, integration reliability, UX improvements |
| Commercial validation | Weeks 11–13 | Packaging tests, paid continuation conversations, launch decision |

## 12. Approval

| Name | Role | Decision | Date |
|---|---|---|---|
| TBD | Product owner | Pending | TBD |
| TBD | Engineering lead | Pending | TBD |
| TBD | Pilot representative | Pending | TBD |

