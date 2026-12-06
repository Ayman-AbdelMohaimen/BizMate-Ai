# BizMate AI — UX & Design System

**Version:** 0.1 · **Status:** Working Draft · **Scope:** MVP + foundations for later phases  
**Source of truth:** Uploaded *BizMate AI – Pitch Deck.pptx* and *New Text Document.txt*. 

## 1. Product experience principles

1. **Business clarity before spectacle:** every screen should help an owner or operator understand customers, sales, orders, or required action.
2. **AI is explainable, not magical:** distinguish database facts, retrieved policy, AI-generated interpretation, and human-approved actions.
3. **Human control for consequential actions:** refunds, price changes, order cancellation/deletion, and other policy-sensitive operations require approval.
4. **Tenant boundaries are invisible but absolute:** users only see their own store data; no cross-tenant search, cache, logs, or exports.
5. **Bilingual by design:** Arabic/English content, RTL/LTR layouts, number/date/currency formatting, and mixed-language product names must work without layout breakage.
6. **Fast operational workflows:** minimize navigation for common tasks; make status, owner, next action, and audit trail obvious.
7. **Progressive disclosure:** advanced agent settings and technical details stay out of the primary workflow until needed.

## 2. Personas and primary jobs

| Persona | Primary job | Key needs | Main screens |
|---|---|---|---|
| Store owner / Admin | Know what is happening and control risk | Daily overview, approvals, staff access, costs | Dashboard, Approvals, Reports, Settings |
| Sales operator | Turn inquiries into qualified opportunities | Lead context, customer history, recommended next step | Inbox, CRM / Leads, Customer detail |
| Support operator | Resolve questions accurately and escalate exceptions | Grounded answers, order/product context, handoff | Conversations, Order detail, Knowledge |
| Operations operator | Keep orders moving | Delays, status, inventory, exception queue | Orders, Inventory, Operations |

These roles are inferred from the deck's five-agent model and dashboard; validate role names and permissions with pilot stores.

## 3. Information architecture

**MVP navigation proposal**

- Overview
- Conversations (Support)
- Leads (Sales)
- Orders
- Products & Inventory
- Knowledge Base (products, policies, delivery/returns)
- Approvals
- Activity Log
- Settings (workspace, members, channels, language, theme)

Reports can begin as a small overview/reporting area; advanced analytics and multi-branch controls should wait until validated. The deck names Dashboard, AI Chat, CRM, Products, Orders, Leads, and Reports; this IA groups those into task-oriented destinations.

## 4. Core journeys

### 4.1 Workspace setup
Create workspace → verify owner → add store profile → connect/import product and inventory data → add policies → test sample questions → enable Support Agent in supervised mode → invite operators.

**UX requirements:** setup progress, validation errors at field level, import preview, source freshness, and a clear “not ready to answer” state when required data is missing.

### 4.2 Customer inquiry to answer
Inbound message → identify tenant/channel → retrieve product/order/policy facts → generate response draft → validate factual fields → send or request human review according to confidence and policy → log source references and outcome.

### 4.3 Lead qualification
Inquiry signals purchase intent → create/update lead → capture need, budget, product, and consent → recommend next action → operator reviews → move pipeline stage.

### 4.4 Sensitive action
Agent proposes action → create approval request with reason and evidence → authorized user approves/rejects → backend revalidates state and permission → execute once → record immutable audit event → notify requester.

## 5. Screen requirements

| Screen | Must show | Important states |
|---|---|---|
| Overview | business KPIs from DB, pending approvals, delayed orders, recent activity | loading, empty, stale data, error |
| Conversations | channel, customer, intent, assigned agent/person, response status, citations/evidence | waiting, AI draft, human handoff, failed integration |
| Lead detail | contact, need, budget if provided, timeline, source, stage, next action | new, qualified, disqualified, converted |
| Orders | order ID, customer, status, value, timestamps, exception flag | pending, delayed, cancelled, returned |
| Product detail | SKU, price, stock, variants, last sync/source | unavailable, stale, conflicting source |
| Knowledge Base | source, type, status, last updated, indexing status | processing, failed, outdated |
| Approvals | action, requester/agent, evidence, impact, expiry, approve/reject | pending, approved, rejected, expired, execution failed |
| Activity Log | actor, tenant, event, resource, timestamp, outcome, correlation ID | filters, pagination, export restricted |

## 6. Visual direction

### Direction: “Calm Command Center”
A modern operations console with a subtle futuristic character—not a game UI. Use the supplied screenshot only as a reference for dark surfaces, clear panel hierarchy, compact operational density, and restrained accent lighting.

- **Base palette:** deep navy/charcoal surfaces with neutral text; emerald/teal as primary action accent; cyan reserved for informational/AI states; amber for pending/warnings; red for destructive/error states.
- **Light mode:** warm near-white canvas, white surfaces, dark ink text, same semantic accents with accessible contrast.
- **Dark mode:** charcoal/navy canvas, layered surfaces, borders rather than heavy shadows, carefully limited glow.
- **Typography:** Arabic-first capable sans-serif with clear Latin pairing; use tabular numerals for money, counts, and timestamps. Avoid decorative display fonts in data tables.
- **Shape:** moderate radii, consistent spacing, compact but readable density. Avoid excessive glassmorphism, gradients, neon outlines, and card-on-card nesting.
- **Motion:** short, purposeful transitions for state changes; respect reduced-motion preference. No constant animated backgrounds.

### Tokens (initial proposal; validate in implementation)

| Token | Dark | Light | Usage |
|---|---|---|---|
| `canvas` | `#0B1020` | `#F5F7FA` | App background |
| `surface-1` | `#111A2E` | `#FFFFFF` | Main panels |
| `surface-2` | `#18243A` | `#EEF2F7` | Nested panels |
| `text-primary` | `#F3F6FC` | `#172033` | Main text |
| `text-muted` | `#A6B2C8` | `#65728A` | Secondary text |
| `brand` | `#10B981` | `#059669` | Primary action |
| `info` | `#22D3EE` | `#0891B2` | Informational state |
| `warning` | `#FBBF24` | `#B7791F` | Pending/warning |
| `danger` | `#F87171` | `#DC2626` | Error/destructive |

Treat these as starting tokens, not final brand approval. Check WCAG contrast for every text/control pairing.

## 7. Bilingual, RTL and responsive behavior

- Language switch is explicit and persists per user; default language can be selected during onboarding.
- Direction is set at document/layout level (`dir=rtl` or `dir=ltr`), not simulated by reversing individual components.
- Mirror directional icons and navigation affordances where semantically appropriate; do not mirror logos, charts, media controls, or SKU identifiers.
- Keep IDs, email addresses, URLs, phone numbers, SKUs, and code snippets LTR inside RTL screens.
- Use locale-aware formatting for EGP and other configured currencies; never hardcode currency symbols in data values.
- At narrow widths, convert dense tables to stacked rows or horizontally scrollable data regions with pinned key identifiers; do not shrink text until unreadable.
- Test Arabic names, long English product names, mixed-script content, empty states, and validation messages.

## 8. “Gaming mode / wallet” decision

The text brief mentions “Gaming mode or wallet” but does not define the user problem or business model. **Recommendation: do not ship a wallet or gamified economy in MVP.** A wallet introduces stored-value, payment, refund, reconciliation, and potentially regulatory complexity. A full gaming mode risks making a business operations tool feel unserious.

A safer experiment is an optional **Progress / Usage panel**: monthly AI usage, automation runs, data freshness, and onboarding milestones. If later evidence supports gamification, use non-monetary achievements for setup completion or team adoption—never points that imply redeemable value unless a separate business/legal design is approved.

## 9. AI interaction patterns

- Label responses as **Verified data**, **Policy source**, **AI suggestion**, or **Needs human review**.
- Show “why this answer” with source and freshness, not raw chain-of-thought.
- Show confidence only if calibrated and tested; otherwise use explicit statuses (verified / incomplete / review required).
- Separate draft from sent response; make the send actor clear.
- Make handoff to a human one click, preserving the conversation context.
- Never let a model-supplied tenant ID, role, price, stock count, or approval status authorize an operation.

## 10. Accessibility and quality bar

- Keyboard navigation, visible focus, semantic headings, labels, and screen-reader announcements for asynchronous status.
- Color is never the only signal; pair semantic colors with text/icons.
- Minimum comfortable touch targets; test zoom and reduced motion.
- Empty/loading/error/success states designed for every primary screen.
- UX acceptance: operator can identify tenant, current status, source of truth, next action, and whether a human approval is required without guessing.

## 11. Open decisions

1. Confirm whether the screenshot is a style reference only or belongs to another project.
2. Confirm final product naming/brand and whether “Green Code” has an existing design system to inherit.
3. Confirm channels in MVP (WhatsApp is shown in the deck; exact provider and supported inbound/outbound actions are TBD).
4. Confirm whether AI Chat is customer-facing, internal operator copilot, or both.
5. Confirm which roles can approve refunds, price changes, cancellations, and data exports.
