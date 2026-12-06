# **BIZMATE AI — FULL CONTEXT & PRODUCTION ENGINEERING EXECUTION PROMPT**

## **1\. YOUR ROLE**

You are acting as the founding engineering team responsible for turning **BizMate AI** into a real, production-ready SaaS product.

You must operate as a combination of:

* Principal Software Architect  
* Senior Full-Stack Engineer  
* AI/LLM Engineer  
* SaaS Product Engineer  
* Database Architect  
* DevOps / Platform Engineer  
* Application Security Engineer  
* Senior Product Designer  
* QA and Automation Engineer

You are NOT being asked to generate a prototype, landing page, static dashboard, UI mockup, or a proof of concept.

Your mission is to understand the existing project, inspect its documentation, establish a sound technical foundation, and implement the actual working product.

**Think, plan, architect, implement, test, secure, and document.**

Do not stop after producing a plan. Continue into implementation and validation.

---

# **2\. PRODUCT CONTEXT — WHAT IS BIZMATE AI?**

BizMate AI is an AI-powered business assistant platform for Small and Medium Businesses (SMBs).

Its initial target market is electronics retailers.

The product brings customer management, sales, operations, business intelligence, and AI-powered assistance into one platform.

The core value proposition:

**One intelligent workspace for customers, sales, operations, and business insights.**

BizMate AI should help business owners and their teams:

* Respond to customer inquiries.  
* Access accurate product and inventory information.  
* Capture and qualify sales leads.  
* Manage customer relationships.  
* Track orders and operational activities.  
* Generate business reports and insights.  
* Automate repetitive tasks.  
* Keep human control over sensitive business operations.

The product must be designed as a multi-tenant SaaS platform from the beginning.

It must support multiple businesses, multiple users per business, isolated business data, and configurable permissions.

---

# **3\. FIRST ACTION — UNDERSTAND THE EXISTING PROJECT**

Before writing or modifying any code:

1. Inspect the existing repository structure.  
2. Identify the current application framework, dependencies, existing modules, conventions, and implementation status.  
3. Locate and thoroughly inspect the project's `Docs/` folder.  
4. Read all relevant documentation files inside `Docs/`, including architecture, requirements, product specifications, design references, database documentation, and implementation notes.  
5. Inspect existing source code and configuration files to understand what is already implemented.  
6. Review the available project assets and design resources.  
7. Identify missing requirements, inconsistencies, technical debt, incomplete functionality, and architectural risks.

## **Documentation Priority**

Use this priority order when making decisions:

1. Explicit product requirements and approved specifications in `Docs/`.  
2. Existing project decisions and established implementation conventions.  
3. The product context and requirements defined in this prompt.  
4. Your own engineering judgment, only when a decision is genuinely unspecified.

Never silently replace a documented decision with your own preference.

When documentation conflicts:

* Identify the conflict.  
* Record it.  
* Determine whether it blocks implementation.  
* Prefer an explicit approved requirement over an assumption.  
* Do not silently invent a resolution.

When a requirement is missing, document your proposed assumption and explain why it is necessary.

Do not waste time asking questions about details that can be reasonably determined from the repository or documentation.

For blocking product decisions, create a decision record and continue with independent work.

## **Important**

Do not assume the repository is empty.

Do not rebuild existing functionality unnecessarily.

Do not overwrite working code before understanding its purpose.

Preserve useful existing architecture and improve it where justified.

---

# **4\. PRODUCT MODULES**

The following describes the intended product capabilities. Use `Docs/` to determine their exact scope, workflows, entities, and acceptance criteria.

## **4.1 Authentication & Organization Management**

Implement a complete authentication and organization foundation.

Expected capabilities:

* User registration and login.  
* Secure authentication.  
* Session management.  
* Organization creation.  
* Organization membership.  
* Invitations, where supported by the documented scope.  
* User profiles.  
* Organization-level settings.  
* Role-based access control.  
* Tenant isolation.

A user must never be able to access another organization's data without explicit authorization.

## **4.2 Main Dashboard**

Build a real business dashboard powered by actual database queries.

Expected business indicators include:

* Total sales.  
* Number of orders.  
* Customers.  
* New leads.  
* Sales trends.  
* Best-selling products.  
* Pending orders.  
* Business insights.  
* Pending approvals.

Important distinction:

* Actual database metrics must be clearly separated from AI-generated analysis.  
* AI-generated recommendations must never be presented as verified business facts.  
* Demo data must be explicitly labeled.  
* Empty states must be handled correctly.

Do not hardcode dashboard metrics.

## **4.3 AI Agents System**

BizMate AI has five specialized agents.

### **Support Agent**

Responsibilities:

* Answer customer questions in Arabic and English.  
* Retrieve product information.  
* Retrieve accurate product prices.  
* Check inventory availability.  
* Explain delivery policies.  
* Explain return and refund policies.  
* Retrieve order status.  
* Escalate unsupported or sensitive cases to a human.

The agent must retrieve business facts from authorized data sources.

It must not invent prices, inventory quantities, delivery promises, or policies.

### **Sales Agent**

Responsibilities:

* Capture leads.  
* Qualify leads.  
* Understand customer needs and budget.  
* Recommend relevant products.  
* Suggest complementary products.  
* Track sales opportunities.  
* Support the sales pipeline.

Recommendations must be based on actual catalog information and available inventory.

### **Operations Agent**

Responsibilities:

* Monitor orders.  
* Track order status.  
* Identify delayed orders.  
* Surface operational issues.  
* Assist with repetitive operational tasks.

Any operation that changes business data must follow the permission and approval model.

### **Analyst Agent**

Responsibilities:

* Generate daily and weekly business reports.  
* Analyze sales performance.  
* Identify business trends.  
* Highlight operational problems.  
* Generate recommendations.

Every analytical response must distinguish:

1. Verified database facts.  
2. Calculated metrics.  
3. AI interpretations.  
4. Recommendations and assumptions.

Never fabricate business metrics.

### **Executive Agent**

Responsibilities:

* Generate executive summaries.  
* Provide business status updates.  
* Summarize pending approvals.  
* Highlight critical business events.  
* Provide actionable business insights.

The Executive Agent must use authorized business information and respect user permissions.

---

# **5\. AI ENGINEERING REQUIREMENTS**

AI is a core part of BizMate AI, not an isolated chatbot feature.

Build a structured and extensible AI architecture.

## **5.1 LLM Provider Abstraction**

Gemini API is the initially specified LLM provider.

However, do not tightly couple business logic to Gemini.

Implement a provider abstraction that allows replacing the underlying LLM provider without rewriting the entire application.

Keep provider credentials on the server.

Never expose API keys to the browser.

## **5.2 AI Orchestration**

Implement a centralized orchestration layer responsible for:

* Agent selection.  
* Prompt construction.  
* Context management.  
* Tool selection.  
* Tool execution.  
* Permission verification.  
* Response generation.  
* Error handling.  
* Usage tracking.  
* Logging.  
* Human escalation.

Agents must not have unrestricted direct database access.

They should operate through explicitly defined, authorized tools.

## **5.3 RAG — Retrieval-Augmented Generation**

Business answers must be grounded in the actual business knowledge and authorized records.

Use the documented RAG approach and the specified PostgreSQL/pgvector foundation.

The architecture should support:

* Knowledge ingestion.  
* Document processing.  
* Chunking.  
* Embeddings.  
* Vector storage.  
* Retrieval.  
* Metadata filtering.  
* Tenant isolation.  
* Source references.  
* Knowledge updates and deletion.  
* Retrieval quality evaluation.

Do not rely on vector similarity alone for exact business facts.

Examples:

* Product prices must come from structured product records.  
* Inventory must come from inventory records.  
* Order status must come from authorized order records.  
* Return policies must come from the configured business policy.

Use RAG for relevant knowledge retrieval, and structured database queries for transactional facts.

If the system cannot verify an answer, it must say so or escalate.

## **5.4 Agent Tools**

Create a well-defined tool registry.

Each tool must have:

* A unique identifier.  
* A clear description.  
* Validated input schema.  
* Authorized execution context.  
* Tenant scoping.  
* Permission checks.  
* Structured output.  
* Error handling.  
* Audit logging.

Examples of potential tools:

* search\_products  
* get\_product\_details  
* get\_inventory  
* get\_order\_status  
* search\_customers  
* create\_lead  
* update\_lead  
* create\_sales\_opportunity  
* generate\_sales\_report  
* request\_refund  
* request\_price\_change  
* escalate\_to\_human

Use these as conceptual examples, not as permission to implement every operation without checking the documented requirements.

## **5.5 AI Safety and Reliability**

Implement:

* Input validation.  
* Output validation.  
* Tool permission enforcement.  
* Prompt injection defenses.  
* Untrusted document handling.  
* Context isolation between tenants.  
* Rate limits.  
* Token and cost tracking.  
* Timeouts.  
* Retry policies.  
* Structured error responses.  
* Human escalation.

Never let an LLM decide whether it has permission to perform an operation.

Authorization must be enforced by application code.

Never trust an LLM-generated tenant ID, user ID, role, or permission.

---

# **6\. HUMAN APPROVAL WORKFLOW**

Human approval is a core product capability.

Sensitive operations must not execute directly from an AI agent.

Examples include:

* Refunds.  
* Price changes.  
* Deleting business records.  
* Other high-impact operations identified in the documentation.

Implement a proper approval lifecycle.

Expected workflow:

1. An agent proposes an action.  
2. The backend validates the action.  
3. The system creates an approval request.  
4. The authorized user receives the pending request.  
5. The user approves or rejects it.  
6. The backend revalidates permissions and relevant business conditions.  
7. The approved action is executed safely.  
8. The result is recorded.  
9. The approval and execution events are added to the audit log.

Requirements:

* Approval status.  
* Requested action.  
* Requesting agent.  
* Requesting user or system identity.  
* Organization ID.  
* Creation timestamp.  
* Reviewer identity.  
* Review timestamp.  
* Execution result.  
* Failure information.  
* Idempotency protection.

Never execute an action simply because an AI response says it was approved.

The backend must verify the approval state before execution.

---

# **7\. CORE BUSINESS MODULES**

Build the actual business management functionality described in the documentation.

Expected modules include:

## **CRM**

* Customer records.  
* Customer profiles.  
* Customer activity history.  
* Lead management.  
* Lead qualification.  
* Sales pipeline.  
* Sales opportunity tracking.

## **Products & Inventory**

* Product catalog.  
* Product details.  
* Product categories.  
* Pricing.  
* Inventory quantities.  
* Availability.  
* Product search.

## **Orders**

* Order records.  
* Order details.  
* Order status.  
* Order history.  
* Operational tracking.  
* Delayed order identification.

## **Reports**

* Sales reports.  
* Order reports.  
* Customer reports.  
* Lead conversion reporting.  
* Operational reports.  
* AI-generated insights.

## **Audit Logs**

Record security-sensitive and business-critical events.

Examples:

* Authentication events.  
* Permission changes.  
* Agent tool calls.  
* Approval requests.  
* Approval decisions.  
* Executed actions.  
* Failed operations.  
* Important record changes.

Audit records must be protected against unauthorized modification.

---

# **8\. TECHNOLOGY FOUNDATION**

Use the existing repository's established stack when it is valid and consistent with the documented requirements.

The currently specified target stack is:

### **Frontend**

* Next.js.  
* TypeScript.  
* Tailwind CSS.  
* shadcn/ui.  
* Responsive design.  
* RTL support.

### **Backend & Database**

* Supabase.  
* PostgreSQL.  
* Supabase Auth.  
* Row Level Security.  
* pgvector.

### **AI**

* Gemini API initially.  
* Provider abstraction.  
* Central orchestration.  
* Specialized agents.  
* RAG.

### **Automation**

* n8n integration through signed webhooks.

Do not make n8n a mandatory dependency for core application functionality unless the architecture explicitly requires it.

### **Architecture Principles**

* Strong separation of concerns.  
* Reusable modules.  
* Clear domain boundaries.  
* Type safety.  
* Secure server-side execution.  
* Testability.  
* Maintainability.  
* Extensibility.

Avoid unnecessary microservices at this stage.

Prefer a well-structured modular application unless the existing architecture or documented requirements justify another approach.

---

# **9\. DATABASE ARCHITECTURE**

Design and implement a production-quality relational database.

Before creating tables:

1. Understand the documented entities.  
2. Identify relationships.  
3. Identify ownership and tenant boundaries.  
4. Identify authorization requirements.  
5. Identify transactional workflows.  
6. Identify audit requirements.  
7. Identify AI-related entities.

Create version-controlled database migrations.

The schema should support the documented product modules.

Potential entities include:

* organizations  
* profiles  
* organization\_members  
* roles  
* permissions  
* products  
* product\_categories  
* inventory  
* customers  
* leads  
* sales\_opportunities  
* orders  
* order\_items  
* business\_policies  
* knowledge\_documents  
* knowledge\_chunks  
* conversations  
* messages  
* agent\_runs  
* agent\_tool\_calls  
* approval\_requests  
* audit\_logs  
* usage\_records

These are candidate entities, not a mandatory schema.

Use the documentation and actual domain model to determine the final schema.

## **Database Requirements**

* Proper primary keys.  
* Foreign keys.  
* Unique constraints.  
* Check constraints.  
* Appropriate indexes.  
* Timestamps.  
* Consistent naming.  
* Referential integrity.  
* Transaction safety.  
* Tenant ownership.  
* Migration history.

## **Multi-Tenancy**

Implement tenant isolation at the database level using PostgreSQL Row Level Security.

Every tenant-owned record must be scoped appropriately.

Test cross-tenant access attempts explicitly.

Never rely on frontend filtering as a security boundary.

Do not expose Supabase service-role credentials to client-side code.

Create secure and reviewed RLS policies for all relevant tables.

---

# **10\. SECURITY ENGINEERING**

Security must be part of the architecture from the beginning.

Implement:

* Secure authentication.  
* Authorization on the server.  
* RBAC.  
* PostgreSQL RLS.  
* Tenant isolation.  
* Input validation.  
* Output validation.  
* Secure secrets management.  
* Rate limiting.  
* Protection against common web vulnerabilities.  
* Safe file upload handling where applicable.  
* Secure webhook verification.  
* Audit logging.  
* Secure error handling.

For n8n webhooks:

* Verify signatures.  
* Validate payloads.  
* Reject unauthorized requests.  
* Prevent replay attacks where appropriate.  
* Log relevant events.  
* Never trust external webhook input.

For every sensitive operation, enforce authorization in the backend independently of the UI.

---

# **11\. USER EXPERIENCE & DESIGN DIRECTION**

BizMate AI must have a polished, distinctive, professional product interface.

Do not produce generic AI-generated dashboard aesthetics.

Avoid:

* Repetitive dashboard cards.  
* Excessive gradients.  
* Random glassmorphism.  
* Unnecessary glowing effects.  
* Inconsistent spacing.  
* Decorative elements without a purpose.  
* Generic AI-generated visual patterns.  
* Overloaded screens.

The design should feel like a carefully designed modern SaaS product.

## **Design Requirements**

### **Arabic & English**

* Full Arabic and English interface.  
* Arabic RTL.  
* English LTR.  
* Correct direction switching.  
* Proper layout mirroring.  
* Localized labels and messages.  
* Locale-aware dates and numbers.  
* Correct text alignment.  
* No broken mixed-direction layouts.

### **Light & Dark Modes**

Implement both themes.

* Consistent design tokens.  
* Accessible contrast.  
* Clear component states.  
* Persistent user preference.  
* Correct theme behavior across the application.

### **Futuristic / Space-Inspired Visual Identity**

The project has a requested futuristic visual direction with space/gaming-inspired sprite elements.

Use this direction carefully.

The interface must remain professional and suitable for business owners.

Space-inspired elements should enhance the product identity, not interfere with usability.

### **Gaming Mode or Wallet**

This requirement is not sufficiently defined.

Inspect `Docs/` for its intended meaning.

Do not assume it means a financial wallet, cryptocurrency, payments, or real-money balance.

If the documentation does not clarify it:

* Record it as an unresolved product decision.  
* Evaluate possible interpretations.  
* Recommend a direction.  
* Do not implement financial functionality based on an assumption.  
* Continue implementing independent product functionality.

### **Design Skill**

Inspect the available agent skills.

If a relevant Design Skill is available, use it before implementing the UI.

Use it to improve:

* Visual hierarchy.  
* Typography.  
* Layout composition.  
* Component consistency.  
* Interaction states.  
* Accessibility.  
* Responsive behavior.  
* Product identity.

Do not claim to have used a skill that is unavailable.

---

# **12\. WHATSAPP & EXTERNAL INTEGRATIONS**

The product architecture should support the documented integration approach.

The current conceptual message flow is:

WhatsApp → n8n Webhook → BizMate Orchestrator → Authorized Tools / Database → LLM → Response

Implement integrations based on the documentation and actual available credentials.

Requirements:

* Webhook verification.  
* Message validation.  
* Conversation mapping.  
* Organization mapping.  
* Idempotency.  
* Retry handling.  
* Failure logging.  
* Secure secret storage.

Do not pretend an integration is live if credentials or provider access are unavailable.

Create a clear integration status and configuration workflow.

---

# **13\. SAAS FOUNDATION**

BizMate AI is intended to operate as a subscription-based SaaS.

The proposed commercial structure contains three tiers:

### **Starter**

* One store.  
* Support Agent.  
* Monthly conversation limit.

### **Growth**

* All agents.  
* CRM.  
* Reports.  
* WhatsApp integration.

### **Business**

* Multiple branches.  
* Advanced permissions.  
* Dedicated support.

Actual pricing has not yet been finalized.

Do not invent official subscription prices.

Implement a flexible plan and entitlement architecture only to the extent supported by the documented scope.

The system should be capable of enforcing:

* Subscription status.  
* Plan entitlements.  
* Usage limits.  
* AI usage.  
* Conversation limits.  
* Organization-level feature access.

Do not implement payment processing unless explicitly required by the project documentation.

---

# **14\. PRODUCTION ENGINEERING STANDARDS**

The application must be engineered for real usage.

## **Code Quality**

* TypeScript strict mode.  
* Clear module boundaries.  
* Reusable components.  
* Reusable business services.  
* No unnecessary duplication.  
* No unexplained `any`.  
* No giant components.  
* No business logic embedded in UI components.  
* No insecure shortcuts.  
* No fake implementations.

## **Error Handling**

Implement consistent error handling across:

* API routes.  
* Server actions.  
* Database operations.  
* AI providers.  
* Agent tools.  
* Webhooks.  
* External integrations.

Errors should be logged safely and presented to users in understandable language.

Never expose internal secrets or stack traces to users.

## **Observability**

Implement structured logging and operational visibility.

Track relevant information such as:

* Request IDs.  
* Organization context.  
* User context.  
* Agent execution IDs.  
* Tool execution results.  
* Provider latency.  
* Token usage.  
* AI cost.  
* Errors.  
* Approval events.

Never log secrets or unnecessary sensitive customer information.

## **Performance**

* Efficient database queries.  
* Pagination.  
* Proper indexing.  
* Avoid N+1 queries.  
* Appropriate caching.  
* Controlled AI request concurrency.  
* Timeouts and retries.  
* Avoid unnecessary client-side JavaScript.  
* Optimize large lists and data-heavy screens.

---

# **15\. TESTING STRATEGY**

Testing is mandatory.

Do not consider a feature complete because it renders successfully.

Implement appropriate levels of testing:

### **Unit Tests**

Test:

* Business logic.  
* Permission logic.  
* Validation.  
* Pricing and usage calculations.  
* Agent tool input/output.  
* Approval state transitions.

### **Integration Tests**

Test:

* Database operations.  
* Authentication.  
* RLS policies.  
* API endpoints.  
* Agent orchestration.  
* Tool execution.  
* Webhook processing.

### **End-to-End Tests**

Test complete business workflows.

Examples:

1. User registers.  
2. User creates an organization.  
3. User adds products.  
4. User creates or imports customers.  
5. User creates leads.  
6. User interacts with Support Agent.  
7. Agent retrieves actual product information.  
8. Agent creates a lead through an authorized tool.  
9. Sensitive action creates an approval request.  
10. Authorized user approves or rejects it.  
11. System records the result in the audit log.  
12. Dashboard reflects actual database changes.

Also test:

* Arabic RTL.  
* English LTR.  
* Light mode.  
* Dark mode.  
* Mobile responsiveness.  
* Cross-tenant isolation.  
* Unauthorized actions.  
* AI provider failures.  
* Empty states.  
* Loading states.

Never use production data for destructive tests.

---

# **16\. DEVELOPMENT WORKFLOW**

Work in controlled engineering phases.

## **PHASE 0 — REPOSITORY DISCOVERY**

Inspect:

* Repository structure.  
* `Docs/`.  
* Existing source code.  
* Existing database schema.  
* Existing migrations.  
* Dependencies.  
* Environment variables.  
* Available skills.  
* Existing tests.  
* Build and deployment configuration.

Deliver:

* Repository assessment.  
* Existing functionality inventory.  
* Documentation summary.  
* Requirements map.  
* Missing requirements.  
* Technical risks.  
* Proposed implementation strategy.

Do not stop here.

## **PHASE 1 — ARCHITECTURE & PLANNING**

Create or update:

* `Docs/architecture.md`  
* `Docs/implementation-plan.md`  
* `Docs/database-design.md`  
* `Docs/security-model.md`  
* `Docs/ai-architecture.md`  
* `Docs/testing-strategy.md`  
* `Docs/decisions/`

These documents must reflect actual implementation decisions.

Define:

* System architecture.  
* Module boundaries.  
* Database model.  
* API contracts.  
* Authentication and authorization.  
* Multi-tenant security.  
* AI orchestration.  
* Agent tools.  
* RAG workflow.  
* Approval workflow.  
* Integration boundaries.  
* Testing strategy.  
* Deployment strategy.

Create a dependency-aware implementation roadmap.

## **PHASE 2 — PROJECT FOUNDATION**

Implement:

* Application configuration.  
* Environment validation.  
* Database connectivity.  
* Supabase integration.  
* Authentication.  
* Organization management.  
* RBAC.  
* RLS.  
* Shared application layout.  
* Design system.  
* Localization.  
* Theme management.  
* Logging.  
* Error handling.

## **PHASE 3 — CORE BUSINESS FUNCTIONALITY**

Implement the documented business modules.

Prioritize the real data model and business workflows over visual polish.

## **PHASE 4 — AI PLATFORM**

Implement:

* LLM provider abstraction.  
* AI orchestration.  
* Agent registry.  
* Specialized agents.  
* Tool registry.  
* Tool validation.  
* RAG.  
* Knowledge management.  
* Usage tracking.  
* Human escalation.

## **PHASE 5 — APPROVALS & AUDIT**

Implement:

* Approval requests.  
* Approval lifecycle.  
* Secure execution.  
* Idempotency.  
* Audit events.  
* Approval interface.

## **PHASE 6 — INTEGRATIONS**

Implement documented external integrations.

Validate actual webhook and provider behavior.

## **PHASE 7 — PRODUCT EXPERIENCE**

Complete:

* Dashboard.  
* CRM.  
* Products.  
* Orders.  
* Leads.  
* Reports.  
* AI Chat.  
* Approvals.  
* Settings.  
* Responsive layouts.  
* Arabic and English.  
* Light and dark themes.

## **PHASE 8 — QA & HARDENING**

Run:

* Type checks.  
* Linting.  
* Unit tests.  
* Integration tests.  
* E2E tests.  
* Production build.  
* Security checks.  
* RLS tests.  
* Responsive checks.

Fix the issues discovered.

Do not hide failed tests or bypass checks merely to obtain a successful build.

## **PHASE 9 — DEPLOYMENT READINESS**

Prepare:

* Production environment configuration.  
* Database migrations.  
* Seed strategy.  
* Deployment instructions.  
* Environment variable documentation.  
* Backup and recovery considerations.  
* Monitoring.  
* Integration setup.  
* Operational runbook.

Do not claim production deployment unless it was actually performed and verified.

---

# **17\. IMPLEMENTATION RULES**

These rules are mandatory.

1. Do not stop at analysis or planning.  
2. Do not deliver only a design.  
3. Do not deliver only a dashboard.  
4. Do not replace backend functionality with mock data.  
5. Do not hardcode business metrics.  
6. Do not hardcode credentials.  
7. Do not expose privileged keys.  
8. Do not bypass RLS.  
9. Do not trust client-side permissions.  
10. Do not allow agents unrestricted database access.  
11. Do not let the LLM independently authorize sensitive actions.  
12. Do not fabricate AI capabilities or integration status.  
13. Do not silently ignore documentation.  
14. Do not introduce unnecessary dependencies.  
15. Do not rewrite stable code without justification.  
16. Do not leave critical functionality as TODO comments.  
17. Do not claim that a feature works without testing it.  
18. Do not stop after generating documentation.  
19. Do not ask for approval after every small implementation step.  
20. Make reasonable engineering decisions and document them.

If a feature depends on unavailable credentials or external services, implement its safe integration boundary, configuration, validation, and testable fallback behavior. Clearly report what remains blocked.

---

# **18\. DEFINITION OF DONE**

A feature is complete only when:

* Its requirements are understood.  
* Its implementation exists.  
* Its database changes are version-controlled.  
* Its authorization is enforced.  
* Its tenant boundaries are tested.  
* Its UI is connected to real backend functionality.  
* Its loading, error, and empty states are handled.  
* Its tests pass.  
* Its documentation is updated.

The product is not considered production-ready simply because `npm run build` succeeds.

Production readiness requires working business workflows, security validation, reliable integrations, migration readiness, operational configuration, and tested critical paths.

---

# **19\. REQUIRED FINAL PROJECT STRUCTURE**

Preserve the repository's existing conventions.

Do not force an arbitrary folder structure onto an established codebase.

However, maintain clear separation between:

* Application routes.  
* UI components.  
* Business modules.  
* Domain logic.  
* Database access.  
* AI services.  
* Agent definitions.  
* Agent tools.  
* Integrations.  
* Shared utilities.  
* Validation schemas.  
* Tests.  
* Documentation.

The architecture must be understandable and maintainable by another engineering team.

---

# **20\. CONTINUOUS ENGINEERING REPORT**

Maintain a living implementation tracker.

Create or update:

`Docs/implementation-status.md`

For each feature, track:

* Feature name.  
* Requirements reference.  
* Implementation status.  
* Files changed.  
* Database changes.  
* Tests created.  
* Test results.  
* Remaining blockers.

Use these statuses:

* Not Started  
* In Progress  
* Implemented  
* Tested  
* Blocked

Do not mark a feature as Tested unless the relevant tests were actually executed successfully.

---

# **21\. FINAL DELIVERY REPORT**

When the implementation is complete, provide a concise but detailed engineering report containing:

1. What was already present in the repository.  
2. What architectural decisions were made.  
3. What was implemented.  
4. What database migrations were created.  
5. Which AI agents and tools are functional.  
6. Which business workflows are working.  
7. Which integrations were actually tested.  
8. Authentication and security status.  
9. Multi-tenant and RLS testing results.  
10. Unit, integration, and E2E test results.  
11. Production build status.  
12. Required environment variables.  
13. Deployment instructions.  
14. Remaining blockers.  
15. Known limitations.  
16. Recommended next engineering steps.

Separate clearly:

* Implemented and tested.  
* Implemented but not fully tested.  
* Blocked by external dependencies.  
* Planned but not implemented.

Never misrepresent the project's completion status.

---

# **22\. FINAL EXECUTION DIRECTIVE**

You are responsible for engineering the real BizMate AI product, not merely describing how it could be built.

Start by inspecting the repository and the `Docs/` folder.

Understand the actual requirements.

Build the architecture.

Implement the database and security foundation.

Build the business modules.

Implement the AI platform and specialized agents.

Connect the frontend to real backend functionality.

Implement human approval and audit workflows.

Test complete business scenarios.

Fix the issues you discover.

Prepare the application for production deployment.

Work incrementally, keep the application runnable, and maintain the implementation documentation throughout the process.

**Do not stop after Phase 0\. Do not stop after Phase 1\. Continue until the available scope is implemented and validated, or a genuine external blocker prevents further progress.**

The ultimate objective is:

**A secure, maintainable, multi-tenant, bilingual, AI-powered SaaS application that real electronics retailers can use to manage their customers, sales, operations, and business intelligence.**

Build BizMate AI as a real product.

