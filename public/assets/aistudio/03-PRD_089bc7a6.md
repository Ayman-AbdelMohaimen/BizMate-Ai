# BizMate AI — Product Requirements Document (PRD)

**Version:** 0.1 · **Status:** Draft · **Audience:** Product, Design, Engineering, Pilot Operators

## 1. Product definition

**Vision:** Give electronics retailers a dependable AI-assisted operations workspace where customer conversations and business workflows are grounded in the store's own data, with people retaining control over consequential actions.

**Core promise:** one place for customers, sales, operations, and reports; specialized agents with bounded tools; verifiable facts; human approval; tenant isolation.

### Problem
Store teams handle questions about products, price, availability, delivery, and returns across disconnected tools. Response delays and fragmented records make it harder to convert leads and spot operational issues.

### Target users
- Store owner/admin.
- Support operator.
- Sales operator.
- Operations operator.

The pitch deck describes five AI agents (Support, Sales, Operations, Analyst, Executive). Agent names are system capabilities, not necessarily separate user-facing products.

## 2. MVP outcome

A pilot store can connect/import a minimal set of product, inventory, order, customer, and policy data; receive customer inquiries; get accurate, source-backed responses or human escalation; capture sales leads; view operational exceptions; and approve or reject sensitive proposed actions with an audit trail.

## 3. Functional requirements and user stories

### Epic A — Workspace, identity, tenancy

**FR-A01:** A user can authenticate and access only an authorized workspace.  
**US-A01:** As a store owner, I want to create a workspace so that my store's data and team are separated from other stores.  
**Acceptance:** workspace is created with immutable tenant ID; server derives tenant context from session; unauthorized tenant IDs are rejected; automated isolation tests cover reads/writes/search/cache.

**FR-A02:** Admin can invite team members and assign roles.  
**US-A02:** As an admin, I want to assign operator and approver permissions so that sensitive capabilities are limited.  
**Acceptance:** role changes are audited; least privilege is default; unauthorized actions return a safe denial.

### Epic B — Data and knowledge readiness

**FR-B01:** Admin can import or connect products, inventory, orders, and relevant customer records.  
**US-B01:** As an admin, I want to see a preview and validation report before importing so that bad data does not silently enter the workspace.  
**Acceptance:** schema validation; duplicate detection; row-level errors; source and sync timestamp stored; tenant-scoped import.

**FR-B02:** Admin can add store policies and FAQs as knowledge sources.  
**US-B02:** As an admin, I want to publish return/delivery policies so that Support can answer consistently.  
**Acceptance:** version, status, owner, effective date, and indexing status are visible; unpublished/failed sources are not used as authoritative facts.

### Epic C — Support conversations

**FR-C01:** Support Agent answers questions using permitted tenant data and policies.  
**US-C01:** As a customer, I want to ask about a product's price and availability so that I can decide whether to buy.  
**Acceptance:** price and stock are read from current source data; missing/stale data produces an honest unavailable/verification response; source references are stored.

**FR-C02:** System supports Arabic and English responses.  
**US-C02:** As a customer, I want to communicate in my language so that the answer is understandable.  
**Acceptance:** language detection or explicit preference; mixed-language names preserved; operator can edit before send.

**FR-C03:** Conversations can be handed to a human.  
**US-C03:** As a support operator, I want to receive context and reason for escalation so that I can resolve the issue without asking the customer to repeat everything.  
**Acceptance:** transcript, customer/store context, source references, reason, and previous AI draft are visible; handoff stops autonomous sending for that thread until policy allows resumption.

### Epic D — Sales and leads

**FR-D01:** Sales Agent can create/update a lead from an inquiry.  
**US-D01:** As a sales operator, I want leads to include need, budget (if explicitly provided), product interest, source, and next action so that follow-up is actionable.  
**Acceptance:** no inferred personal data is stored as fact; source and timestamps are recorded; duplicate matching is tenant-scoped.

**FR-D02:** Lead pipeline supports a minimal set of stages.  
**US-D02:** As a sales operator, I want to move a lead through New, Qualified, Offer, Won, and Lost so that I can track outcomes.  
**Acceptance:** stage changes are audited; each open lead can have owner and next action.

### Epic E — Orders and operations

**FR-E01:** Operations view lists connected orders and highlights delayed/exception cases.  
**US-E01:** As an operations operator, I want to see delayed orders and their current status so that I can intervene.  
**Acceptance:** delay rule is configurable/explicit; last sync time visible; stale or failed sync is not presented as current.

**FR-E02:** Operations Agent can summarize exceptions but cannot bypass permissions.  
**Acceptance:** read-only tools by default; any write action creates an approval request or requires explicit operator action.

### Epic F — Approvals and audit

**FR-F01:** Sensitive actions require approval.  
**US-F01:** As an owner, I want to review a proposed refund or price change before it happens so that AI cannot change commercial outcomes on its own.  
**Acceptance:** request contains tenant, actor/agent, action, resource, exact payload, evidence, created/expiry time, and idempotency key; approval is bound to payload hash; backend revalidates before execution.

**FR-F02:** Every tool call and consequential action is logged.  
**US-F02:** As an admin, I want an activity history so that I can investigate what happened.  
**Acceptance:** actor, tenant, event, resource, outcome, timestamp, correlation ID, and redacted metadata stored; secrets and unnecessary personal data excluded.

### Epic G — Owner overview and reporting

**FR-G01:** Overview displays metrics from connected data.  
**US-G01:** As an owner, I want a concise view of sales, orders, leads, delayed orders, and pending approvals so that I know what needs attention.  
**Acceptance:** every metric has a definition, period, and source; sample/demo data is clearly labeled; AI interpretation is visually distinct from factual metrics.

### Epic H — Preferences

**FR-H01:** Arabic/English and light/dark modes.  
**Acceptance:** preference persists per user; RTL/LTR is correct; key screens pass mixed-script and responsive tests.

## 4. Agent boundaries

| Agent | MVP responsibility | Allowed capability | Guardrail |
|---|---|---|---|
| Support | Answer product, price, stock, delivery, return-policy questions | Read products, inventory, policies, order status; draft reply | Never invent facts; escalate ambiguity and sensitive requests |
| Sales | Capture/qualify leads and suggest next action/products | Read conversation/product data; create/update lead within policy | Do not fabricate budget/intent; no unapproved discounts |
| Operations | Surface delayed orders and exceptions | Read orders/status; propose action | Write operations require explicit permission/approval |
| Analyst | Summarize trends from available data | Read-only aggregate queries | Label hypotheses separately from observed facts |
| Executive | Owner summary and pending approvals | Read approved summaries and approval queue | No autonomous high-impact execution |

## 5. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | All tenant-owned records are tenant-scoped; RLS is defense-in-depth, not the only control |
| NFR-02 | Authorization | Server-side RBAC and action-level authorization for every write/tool |
| NFR-03 | Webhooks | Signed requests, timestamp/replay protection, idempotency, secret rotation |
| NFR-04 | Audit | Append-only event history for approvals and consequential actions |
| NFR-05 | Reliability | Retry transient failures with bounded backoff; dead-letter/manual recovery path |
| NFR-06 | Performance | Define and measure p95 API and response latency during pilot; do not promise unmeasured SLA |
| NFR-07 | AI quality | Regression set for price/stock/policy questions; factual answer must be grounded or escalated |
| NFR-08 | Privacy | Minimize PII in prompts/logs; redact secrets; define retention and deletion policies before production |
| NFR-09 | Accessibility | Keyboard support, focus states, semantic labels, reduced motion, adequate contrast |
| NFR-10 | Observability | Structured logs, correlation IDs, tenant-safe metrics, integration health and usage tracking |

## 6. Proposed technical baseline

The pitch deck proposes:

- Frontend: Next.js + TypeScript + Tailwind + shadcn/ui with RTL.
- Backend/data: Supabase PostgreSQL + Auth + pgvector.
- AI: Gemini API behind a replaceable LLM provider interface.
- Automation: n8n through signed webhooks (currently proposed, not yet approved as final architecture).

**Recommended boundary:** keep product authorization, tenant resolution, business rules, approvals, and data writes in the application backend. Treat AI and external automation as untrusted requesters that call narrowly scoped application commands. Do not expose service-role credentials to browser code, model prompts, or third-party workflow nodes.

## 7. Core domain entities (conceptual)

`Tenant`, `User`, `Membership`, `Role`, `Store`, `ChannelConnection`, `Customer`, `Conversation`, `Message`, `Product`, `InventorySnapshot`, `Order`, `Lead`, `LeadStageHistory`, `KnowledgeSource`, `KnowledgeChunk`, `AgentRun`, `ToolInvocation`, `ApprovalRequest`, `AuditEvent`, `UsageRecord`.

Every tenant-owned entity carries `tenant_id`; foreign keys and query policies enforce same-tenant relationships. This is a conceptual inventory, not a finalized schema.

## 8. Release plan

- **Pilot MVP:** tenant/auth, data import, knowledge sources, Support, human handoff, leads, approvals, audit, basic overview.
- **MVP extension:** order exceptions, usage metering, channel integration hardening, owner reports.
- **Later:** all five agents at deeper autonomy, multi-branch operations, advanced analytics, wallet/gamification only if validated.

## 9. Analytics events

Minimum events: `workspace_created`, `data_import_started/completed/failed`, `knowledge_source_published`, `conversation_received`, `answer_drafted`, `answer_sent`, `answer_escalated`, `lead_created`, `lead_stage_changed`, `approval_requested/approved/rejected/expired`, `tool_invocation_succeeded/failed`, `order_exception_detected`, `integration_disconnected`, `usage_recorded`.

Each event should include tenant-safe identifiers, event time, correlation ID, actor type, and outcome. Avoid raw message bodies in general analytics.

## 10. Open questions / acceptance blockers

- Exact channel provider and webhook contract.
- Data source systems and sync strategy for pilot stores.
- Definition of “delayed order” and supported order lifecycle.
- Approval matrix: which roles can approve which action types and monetary thresholds.
- Data retention, deletion, consent, and regional compliance requirements.
- Whether internal operator copilot and customer-facing automation share one conversation surface.
- Green Code architecture conventions and approved runtime/services.
