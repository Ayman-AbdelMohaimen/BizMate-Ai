# ADR-002: Automation & Orchestration — Green Code Alternatives to Mandatory n8n

**Status:** Accepted (2026-12-06 — Native Core + PostgreSQL Job Queue + Optional Signed Webhook Bridge)  
**Date:** 2026-12-06  

## Context
- `Docs/02-BRD.md` & Pitch Deck originally show: `WhatsApp -> n8n Webhook -> BizMate Orchestrator`.
- `BizMate Ai.txt` explicitly requests brainstorming better alternatives aligned with **Green Code** ("عايزين بدايل افضل تتماش مع ساسيتنا في الجرين كود").
- Prompt §8 states: *"Do not make n8n a mandatory dependency for core application functionality unless the architecture explicitly requires it."*
- `Production & Markiting/bizmate-hub.html` already logged early alignment (`ADR-001`: Supabase Queues over Temporal; `ADR-004`: Native Adapters first).

## Options Evaluated (Green Code Framework, 1–5)

| Option | Perf | Energy | Simplicity | Maintainability | Footprint | Total | Analysis |
|---|---|---|---|---|---|---|---|
| **1. Native Backend Adapters + Supabase Queues (`pgmq` / `pg_cron`)** *(Recommended Core)* | 5 | 5 | 5 | 5 | 5 | **25/25** | Zero extra container/server! Uses PostgreSQL already running for BizMate (`pgmq` durable queue + retries + dead-letter). Direct HMAC-verified `/api/webhooks/inbound/whatsapp` route calls `ai-orchestrator` in-process with zero extra HTTP hop or idle workflow engine RAM. |
| **2. Trigger.dev / Inngest (Serverless Durable Workflows)** | 4 | 4 | 3 | 4 | 3 | **18/25** | Strong step retries & long-running delays (e.g., 48h follow-ups), but adds an external vendor/worker service and SDK weight. Good **Phase 2+** option only if multi-day step workflows outgrow `pgmq`. |
| **3. Self-Hosted n8n (Separate Node.js Workflow Engine)** | 2 | 2 | 2 | 3 | 1 | **10/25** | Runs a heavy separate Node/SQLite/Redis container 24/7 (high idle CPU/RAM/energy waste), introduces a second place where business logic & secrets leak, and duplicates webhook parsing. |
| **4. Native Core + Optional Signed Webhook Bridge (n8n-Compatible)** | 5 | 5 | 4 | 5 | 5 | **24/25** | Core product runs **100% natively** on Next.js/Express + Supabase Queues (`pgmq`). Exposes a single clean signed webhook contract so *if* an enterprise pilot store already uses n8n/Zapier/Make, they can plug in without core depending on it. |

## Recommendation
Adopt **Option 4 (Native Core + Supabase `pgmq` Queues + Optional Signed Webhook Bridge)**:
1. **Zero Bloat & Energy Savings:** Eliminates running an always-on n8n server for MVP/Pilot. All WhatsApp & order-delay automation runs directly inside the BizMate modular monolith + PostgreSQL `pgmq` durable queue.
2. **Unified Security & Audit:** Secrets stay in one backend; every inbound/outbound message passes through the same `webhook_receipts` idempotency + `audit_events` pipeline.
3. **Zero Lock-in:** Enterprise stores with existing n8n flows can still connect via the same HMAC-SHA256 signed webhook endpoint.
