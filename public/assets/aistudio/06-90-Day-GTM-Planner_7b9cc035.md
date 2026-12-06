# BizMate AI — 90-Day Go-to-Market Planner

**Version:** 0.1 · **Status:** Execution draft · **Initial segment:** Electronics retailers · **Pilot cohort:** 3–5 stores

## 1. GTM objective

Use a controlled 90-day program to validate that electronics retailers can onboard their data, use BizMate AI for supervised Support and Sales workflows, measure operational value, and demonstrate willingness to continue on a paid plan.

The first six weeks follow the pitch deck's proposed sequence: weeks 1–2 prepare store data and the knowledge base; weeks 3–6 run Support and Sales with store staff. Days 43–90 are a proposed extension for hardening and commercial validation—not a claim that launch readiness is already achieved.

## 2. Target customer hypothesis

**Initial ICP hypothesis:** independent or small-chain electronics retailers with meaningful daily inbound product questions, a small sales/support team, and product/inventory/order information that can be accessed or exported.

Qualify stores by:
- Recurring questions about product availability, price, delivery, and returns.
- High enough inquiry volume to measure response-time impact.
- Named owner/champion who can provide data and feedback.
- Ability to share a permitted sample of product, inventory, order, and policy data.
- Willingness to run a supervised pilot and review results weekly.

Do not set a hard daily-order threshold until interviews establish a useful segment boundary.

## 3. 90-day phases

### Days 1–14 — Discovery, recruitment, readiness

| Window | Activity | Deliverable / exit condition |
|---|---|---|
| Days 1–3 | Confirm ICP hypothesis; build pilot qualification script | Interview guide and qualification rubric |
| Days 1–5 | Recruit and interview candidate electronics stores | 8–12 discovery conversations as a planning target; target 3–5 pilot commitments |
| Days 4–7 | Map each store's channels, data sources, policies, and workflow | Store readiness map and integration risks |
| Days 5–10 | Capture baseline response time, inquiry categories, lead follow-up, and order exceptions | Baseline scorecard per store |
| Days 8–12 | Import sample data; validate products, prices, stock, policies | Data quality report and known gaps |
| Days 10–14 | Configure tenant, roles, knowledge sources, supervised test questions | Pilot acceptance checklist signed |

**Gate A:** Do not activate customer-facing AI if price/stock/policy sources are incomplete, tenant isolation is untested, or human escalation is unavailable.

### Days 15–42 — Supervised pilot (weeks 3–6)

| Window | Activity | Deliverable / exit condition |
|---|---|---|
| Days 15–18 | Staff training; shadow mode using real inquiries | Operators can inspect drafts and escalate |
| Days 19–24 | Limited Support Agent rollout for approved question categories | Daily QA sample and issue log |
| Days 25–30 | Expand categories only after accuracy review; enable lead capture | Lead records include owner and next action |
| Days 31–35 | Introduce Sales workflow and basic pipeline | Staff use pipeline on real qualified leads |
| Days 36–42 | Weekly review with each store; compare with baseline | Pilot scorecard, operator feedback, safety review |

**Operating rule:** start with draft/supervised responses. Increase automation only for categories that pass the agreed evaluation and operational checks. Refunds, price changes, cancellations/deletions, and other sensitive actions remain approval-gated.

### Days 43–60 — Product hardening and proof of value

| Window | Activity | Deliverable / exit condition |
|---|---|---|
| Days 43–49 | Analyze failures, escalations, missing data, and cost drivers | Ranked product backlog and root-cause report |
| Days 47–53 | Improve integrations, freshness checks, idempotency, retries, monitoring | Reliability test results |
| Days 50–56 | Validate tenant isolation, roles, approval flows, audit coverage | Security and governance sign-off |
| Days 54–60 | Build per-store value summary and actual usage-cost model | Evidence pack per pilot store |

### Days 61–90 — Commercial validation and launch decision

| Window | Activity | Deliverable / exit condition |
|---|---|---|
| Days 61–68 | Interview pilot owners about value, gaps, and buying criteria | Pricing/packaging feedback |
| Days 65–74 | Test Starter/Growth/Business packaging against actual cost | Costed plan definitions; prices remain pending approval |
| Days 70–80 | Offer paid continuation to qualified pilot stores | Documented yes/no/objection per store |
| Days 76–84 | Prepare onboarding, support, case-study permission, demo | Launch readiness checklist |
| Days 85–90 | Review KPIs, risks, unit economics, and pilot conversion | Go / iterate / stop decision and next-quarter plan |

## 4. Weekly operating cadence

- **Daily (15 minutes):** integration health, failed jobs, escalations, approval queue, AI usage/spend anomalies.
- **Twice weekly:** review a sample of AI responses for factual accuracy and policy compliance.
- **Weekly per store:** response-time trend, lead follow-up, delayed orders, staff feedback, unresolved blockers.
- **Weekly product review:** top three defects, top three requested improvements, cost per tenant, release decision.
- **Day 14 / 42 / 60 / 90:** formal gate review with written decision and owner.

## 5. KPI scorecard

| KPI | Definition | Baseline | Initial target / rule |
|---|---|---|---|
| First response time | Median inbound-to-first-response | Measure per store | Aim for ≥30% improvement; validate channel comparability |
| Factual accuracy | Sampled answers correct on price/stock/policy | Establish before rollout | Critical factual errors must be zero in approved automated categories; otherwise remain supervised |
| Escalation rate | Human handoffs / eligible conversations | Measure | Interpret by category; lower is not always better if safety improves |
| Lead follow-up coverage | Open leads with owner + next action | Measure | ≥90% proposed target |
| Lead conversion | Won / qualified leads | Measure | Baseline first; avoid claiming lift from tiny cohorts |
| Delayed order visibility | Delayed connected orders surfaced | Measure | 100% of records matching agreed delay rule |
| Availability | Successful integration/job runs | Measure | Set target after provider/runtime selection |
| Cost per conversation | Attributed AI + messaging + automation cost | Measure | Must fit pricing model with margin buffer |
| Paid continuation | Pilot stores choosing paid continuation | 3–5 pilot stores | Record exact count and reasons; no assumed conversion target |

## 6. Pilot budget template

| Cost line | Amount | Owner | Notes |
|---|---:|---|---|
| Product/engineering time | TBD | TBD | Include onboarding and integration work |
| Hosting/database | TBD | TBD | Separate shared and tenant-attributed costs |
| LLM usage | TBD | TBD | Meter tokens/provider/model |
| Messaging/channel fees | TBD | TBD | Based on provider invoices |
| Automation/runtime | TBD | TBD | Per execution/runtime allocation |
| Customer onboarding/support | TBD | TBD | Track hours per store |
| Research/content/demo | TBD | TBD | Avoid broad paid acquisition before proof |
| Contingency | TBD | TBD | Set after actual cost baseline |
| **Total** | **TBD** | | |

## 7. GTM messaging hypotheses

**Primary message:** “Respond to customers with answers grounded in your store data—and keep control of sensitive decisions.”

Supporting proof points to validate:
- Faster handling of repetitive product and policy questions.
- Leads captured with context and next action.
- Delayed orders and pending approvals visible in one workspace.
- AI suggestions separated from verified business facts.
- Human approval and audit trail for sensitive actions.

Avoid unsupported claims such as guaranteed sales lift, fully autonomous operations, or a fixed percentage of staff time saved before pilot measurement.

## 8. Sales and onboarding assets

- One-page product overview and short demo using clearly labeled sample data.
- Store data readiness checklist (products, SKUs, prices, stock, policies, order statuses).
- Security/tenancy/approval explainer.
- Pilot agreement covering data access, scope, duration, support, feedback, and deletion/retention.
- Weekly scorecard template.
- Cost and package explainer after actual usage data is available.

## 9. Go / iterate / stop criteria at Day 90

**Go:** at least one repeatable onboarding path; core workflows used by pilot staff; critical factual/tenant/approval controls pass; per-tenant cost is measurable; at least some pilot customers show credible paid-continuation intent.

**Iterate:** customer value is visible but integrations, data readiness, accuracy, or packaging are not repeatable yet.

**Stop or reposition:** stores cannot provide data, usage does not solve a meaningful problem, cost to serve exceeds credible willingness to pay, or trust/safety issues cannot be mitigated.

## 10. Owners and decision log

| Workstream | Owner | Backup | Status |
|---|---|---|---|
| Pilot recruitment | TBD | TBD | Not assigned |
| Store onboarding/data | TBD | TBD | Not assigned |
| Support/Sales workflows | TBD | TBD | Not assigned |
| Security/approval review | TBD | TBD | Not assigned |
| Usage/cost measurement | TBD | TBD | Not assigned |
| Customer research/pricing | TBD | TBD | Not assigned |

