# BizMate AI — Brand Identity & Design System Guidelines

## 1. Brand Essence
- **Brand Name:** BizMate AI
- **Tagline (EN):** Your Business Copilot / Smarter Business. Bigger Growth.
- **Tagline (AR):** مساعدك الذكي لإدارة ونمو أعمالك
- **Slogan:** Build. Automate. Grow.
- **Visual DNA:** Cosmic Dark Glassmorphism + Luminous Electric Violet (`#8B5CF6`) to Neon Cyan (`#22D3EE`) energy.

## 2. Logo System (`/logos/`)
- `bizmate-logo-horizontal-dark.svg` — Primary header & sidebar lockup on dark surfaces.
- `bizmate-logo-horizontal-light.svg` — Light mode & printed documents.
- `bizmate-logo-stacked-dark.svg` — Auth screens, pitch decks, and social avatars.
- `bizmate-icon-color.svg` / `favicon.svg` — App icon, collapsed sidebar, browser tab.
- `bizmate-icon-mono-white.svg` / `bizmate-icon-mono-dark.svg` — Watermarks & monochrome print.
- **Clear Space:** Maintain minimum padding equal to `0.5x` icon height around all sides.
- **Minimum Size:** `28px` height for digital icon mark, `120px` width for horizontal lockup.

## 3. Frontend 7-Module Mapping (`/icons/`)
Every icon uses a unified `24x24` grid, `1.75px` stroke width, rounded caps/joins, and semantic neon accents:
1. **01 Dashboard** (`dashboard-grid`, `kpi-sales`, `analytics-bars`, `business-insights`)
2. **02 AI Workspace** (`ai-copilot`, `ai-chat`, `ai-agents`, `agent-tasks`)
3. **03 CRM & Leads** (`crm-customers`, `leads-pipeline`, `lead-followups`, `whatsapp-blast`)
4. **04 Business Operations** (`operations-bag`, `products-catalog`, `orders-receipt`, `inventory-stock`)
5. **05 Automation Center** (`automation-center`, `triggers-zap`, `workflows-inngest`, `integrations-plug`)
6. **06 Approvals & Audit** (`approvals-shield`, `human-approval`, `audit-logs`, `escalation-alert`)
7. **07 Settings & Billing** (`settings-gear`, `multi-tenant`, `permissions-key`, `billing-plan`)

## 4. Technical Stack Alignment
Designed directly for **Next.js App Router + Supabase PostgreSQL + Supabase Queues + Inngest + Core Agent Runtime + n8n**, with full RTL Arabic (`Cairo`) & LTR English (`Plus Jakarta Sans`) support via CSS logical properties.
