# ADR-004: "Gaming Mode or Wallet" Scope Resolution

**Status:** Accepted (Consistent across `Docs/01`, `02`, `04`)  
**Date:** 2026-12-06  

## Context
`BizMate Ai.txt` mentions *"Gaming mode or wallet"*, and Prompt §11 instructs us not to assume it means a financial wallet, stored-value balance, cryptocurrency, or real money.

## Evaluation
1. **Financial / Stored-Value Wallet:** Introduces payment processing, ledger reconciliation, refunds, and financial compliance outside the validated pilot scope (ranked `0.28` / `WON'T` in `04-MVP-Scope-Matrix.md`).
2. **Full Gaming Mode / Points Economy:** Risks undermining trust with electronics store owners managing real inventory and money (`0.55` / `WON'T` in MVP).
3. **Operational Readiness & Usage Metering Panel (Recommended):** Provides clear progress indicators (Store Onboarding Readiness %, Monthly AI Token Allowance meter at 70%/85%/100% thresholds, Pilot Milestone checklist) without monetary balances or arcade gamification.

## Decision
Do **not** implement a stored-value wallet or gaming points economy in MVP. Implement a clean **Workspace Readiness & AI Usage Allowance** indicator in Overview / Settings, aligned with `05-SaaS-Pricing-Calculator.md` §7.
