# ADR-003: Design System Reconciliation (Calm Command Center vs Brand Kit + GreenCode)

**Status:** Accepted (2026-12-06 — Calm Command Center + Brand Kit Accents + PWA)  
**Date:** 2026-12-06  

## Conflict Identified
1. **`Docs/01-UX-Design-System.md` ("Calm Command Center"):** Proposes `#0B1020` dark / `#F5F7FA` light, `#10B981` emerald primary brand accent, restrained borders, minimal glow/glassmorphism. GitHub `index.html` currently uses `#0B1020` and emerald selection.
2. **`BizMate-AI-Brand-Kit/` (`BRAND-GUIDELINES.md`, `globals.css`, `tailwind.theme.ts`) & `bizmate-landing.html`:** Define `#060714` void / `#0A0D1E` navy / `#11162F` surface, Electric Violet `#7C3AED` + Neon Cyan `#22D3EE` brand accents, `Cairo` (AR) + `Plus Jakarta Sans` (EN) + `JetBrains Mono`, and `.bm-glass-card`.
3. **`greencode-playbook` Skill:** Mandates Mobile-First (`@media (min-width: ...)`), `em` units over `px`, `2.75em` (~44px) touch targets, zero horizontal overflow at `20em` (320px), and Full PWA readiness.

## Resolution Proposal
Combine the **visual identity of `BizMate-AI-Brand-Kit`** with the **ergonomic restraint of `01-UX-Design-System.md`** and **GreenCode CSS rules**:
- **Surfaces & Brand:** Adopt `--bm-bg-void` (`#060714`), `--bm-bg-navy` (`#0A0D1E`), `--bm-bg-surface` (`#11162F`) in Dark Mode and `#F8FAFC` / `#FFFFFF` in Light Mode; use `#7C3AED` (Violet) for primary brand CTAs, `#22D3EE` (Cyan) for AI states, and `#10B981` (Emerald) strictly for positive financial/sales KPIs & verified states.
- **Restraint ("Zero AI Slop"):** Restrict `backdrop-filter` glassmorphism to top navigation and modal overlays (NOT every data table card, preserving GPU energy and readability). No animated background glows inside operational screens.
- **Typography & Units:** `Cairo` / `IBM Plex Sans Arabic` (AR) + `Plus Jakarta Sans` (EN) + `JetBrains Mono` (`tabular-nums` for currency/SKU/KPIs); custom CSS uses `em` units with `1px` hairline borders only.
- **PWA:** Add `/manifest.webmanifest` + lightweight cache-safe `sw.js` (excluding `/api/*`) + mobile icon configuration in Settings.
