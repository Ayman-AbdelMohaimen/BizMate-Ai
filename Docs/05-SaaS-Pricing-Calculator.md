# BizMate AI — SaaS Pricing Calculator

**Version:** 0.1 · **Status:** Model template; prices intentionally unset until usage and market data are collected.

## 1. Pricing objective

Price BizMate AI so that each plan covers tenant-level variable costs (model usage, messaging, automation, storage, and support) while leaving room for product development, sales, and gross margin. The supplied pitch deck defines three intended packages—Starter, Growth, Business—but explicitly leaves prices blank pending market research.

Do not price only by number of “AI agents.” Price by a combination of included business value, fair usage limits, and overage controls.

## 2. Cost model inputs

Fill with measured provider invoices and pilot telemetry. Keep currency consistent (suggested reporting currency: EGP for Egypt-facing customers, with USD provider costs converted using an explicitly maintained FX rate).

### Fixed monthly company costs

| Input | Symbol | Value |
|---|---|---:|
| Hosting / app runtime | F1 | TBD |
| Database / storage / backups | F2 | TBD |
| Observability / logging | F3 | TBD |
| Shared messaging / integration fees | F4 | TBD |
| Support & operations payroll allocation | F5 | TBD |
| Product / engineering allocation | F6 | TBD |
| Sales & marketing fixed spend | F7 | TBD |
| Other fixed costs | F8 | TBD |
| **Total fixed cost** | **F** | `SUM(F1:F8)` |

### Per-tenant monthly variable costs

| Driver | Symbol | Measurement |
|---|---|---|
| Input tokens | Tin | Actual tokens by model/provider and tenant |
| Output tokens | Tout | Actual tokens by model/provider and tenant |
| Model cost per 1M input tokens | Pin | Provider rate at time of calculation |
| Model cost per 1M output tokens | Pout | Provider rate at time of calculation |
| Messages / conversations | M | Billable channel units and internal count, clearly distinguished |
| Messaging cost per unit | Pmsg | Actual provider rate |
| Automation executions | X | Count of workflow/job executions |
| Cost per execution or compute allocation | Pexec | Actual runtime/provider cost |
| Storage / vector usage | S | Tenant-attributed storage/compute allocation |
| Support time | H | Support hours × loaded hourly cost |
| Other variable fees | O | Tenant-attributed costs |

**Estimated AI cost:** `AI = (Tin / 1,000,000 × Pin) + (Tout / 1,000,000 × Pout)`  
**Variable cost per tenant:** `VC = AI + (M × Pmsg) + (X × Pexec) + S + H + O`

If a provider charges by request, audio minute, image, or cached token, add separate lines. Do not hide all consumption under a single “conversation” metric.

## 3. Plan architecture (feature boundaries, not prices)

| Plan | Proposed customer | Included value | Limits to define from pilot |
|---|---|---|---|
| Starter | Single-store small retailer | One workspace, Support Agent, basic knowledge sources, basic inbox, essential reporting | Active channels, monthly conversations, included model budget, seats, data sync frequency |
| Growth | Store with sales/support team | Starter + Sales Agent, lead pipeline, order visibility, reports, approval workflows, priority integration support | Seats, channels, monthly usage budget, automation executions, retention |
| Business | Larger operator / multi-location need | Advanced roles, multiple stores/branches if supported, advanced controls, higher limits, support/SLA options | Branches, seats, API limits, retention, SLA and onboarding scope |

Avoid promising “all agents” in Growth until Operations, Analyst, and Executive capabilities are production-ready and costed.

## 4. Calculate a sustainable price

Let:
- `VC` = variable monthly cost per tenant.
- `GM` = target gross margin as decimal (e.g., 0.75).
- `P_floor` = minimum price to cover variable cost at target gross margin.
- `ValuePremium` = validated value-based premium, if willingness-to-pay research supports it.

`P_floor = VC / (1 - GM)`  
`SuggestedPrice = MAX(P_floor, ValueBasedFloor)`

This is a floor, not a final market price. Also verify fixed-cost coverage:

`ContributionPerTenant = Price - VC`  
`BreakEvenTenants = FixedMonthlyCost / ContributionPerTenant`

If `ContributionPerTenant <= 0`, the plan is not viable at that price/usage profile.

## 5. CAC, LTV and payback

`CAC = (SalesSpend + MarketingSpend + AcquisitionPayroll) / NewPayingTenants`

`MonthlyGrossProfitPerTenant = ARPA - VC`  
`GrossMargin = (ARPA - VC) / ARPA`

A simple churn-based approximation:

`LTV = MonthlyGrossProfitPerTenant / MonthlyLogoChurn`

`LTV:CAC = LTV / CAC`  
`CAC Payback Months = CAC / MonthlyGrossProfitPerTenant`

Use cohort-based retention and gross-profit LTV when enough data exists. The simple churn formula is unstable with tiny pilot cohorts; do not present it as reliable investor-grade evidence until sample size and observation period are adequate.

## 6. Scenario worksheet

| Variable | Conservative | Base | High-usage |
|---|---:|---:|---:|
| Monthly active tenants | TBD | TBD | TBD |
| Average conversations / tenant | TBD | TBD | TBD |
| Average input tokens / conversation | TBD | TBD | TBD |
| Average output tokens / conversation | TBD | TBD | TBD |
| Messaging units / conversation | TBD | TBD | TBD |
| Automation executions / conversation | TBD | TBD | TBD |
| Variable cost / tenant | Formula | Formula | Formula |
| Plan price | TBD | TBD | TBD |
| Gross margin | Formula | Formula | Formula |
| Contribution / tenant | Formula | Formula | Formula |
| Break-even tenant count | Formula | Formula | Formula |

## 7. Usage limits and overage policy

- Define included monthly usage in measurable units: conversations/messages, model budget, connected channels, seats, and automation executions.
- Notify at 70%, 85%, and 100% of included allowance.
- At limit: apply a disclosed policy (hard stop, reduced service, or paid overage); never silently create surprise charges.
- Protect customer service continuity: allow human/manual handling even when AI allowance is exhausted.
- Put per-tenant spend caps and global provider budgets in place.
- Log model/provider, token counts, cost basis, and request correlation ID for each billable event.

## 8. Pilot pricing research

For each of the 3–5 pilot stores, record:

1. Current staff time spent on repetitive inquiries.
2. Approximate inquiry volume by channel and day.
3. Current tools and their monthly cost.
4. Value of faster response and improved lead follow-up (measure, do not assume).
5. Actual AI, messaging, automation, hosting, and support cost per tenant.
6. Price reaction to each package and preferred billing unit.
7. Reasons for rejecting or delaying a paid plan.

Test price ranges in customer interviews only after the cost floor is known. Separate willingness-to-pay evidence from compliments about the product.

## 9. Pricing decision checklist

- [ ] Actual token and message costs captured by tenant.
- [ ] Worst-case/high-usage cost scenario tested.
- [ ] Support and onboarding cost included.
- [ ] Gross margin target approved.
- [ ] Plan limits are understandable and enforceable.
- [ ] Overage and hard-stop behavior tested.
- [ ] CAC and retention assumptions labeled as estimates until measured.
- [ ] Starter/Growth/Business packaging validated with pilot stores.
- [ ] FX, taxes, payment fees, and local invoicing considered before publishing prices.

## 10. Current unknowns

No provider pricing, usage volumes, fixed operating costs, CAC, churn, target margin, or validated customer price points were supplied. Therefore this document intentionally contains no invented prices or financial forecasts.
