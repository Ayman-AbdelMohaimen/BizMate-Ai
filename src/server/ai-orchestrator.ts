import { z } from 'zod';
import { and, desc, eq, gte, ilike, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  agentRuns,
  agentToolCalls,
  approvalRequests,
  conversations,
  leads,
  messages,
  orders,
  products,
  tenants,
  usageRecords,
} from '../db/schema.ts';
import { env } from './env.ts';
import { retrievePublishedPolicies } from './rag.ts';
import { createCorrelationId, hashPayload, recordAuditEvent } from './audit.ts';
import { aiServiceRouter } from './ai/service.ts';
import {
  AGENT_CONVERSATION_TEMPLATE,
  EXECUTIVE_REPORT_TEMPLATE,
  getAgentRoleDirective,
  getProfileForAgentRole,
  renderPromptTemplate,
} from './ai/templates.ts';
import type {
  AgentRole,
  LLMConversationTurn,
  LLMToolDeclaration,
  LLMToolParameterSchema,
} from './ai/types.ts';

export interface CitationItem {
  source: string;
  ref: string;
  detail: string;
}

export interface AgentTurnResult {
  replyText: string;
  factLabel:
    | 'verified_data'
    | 'policy_source'
    | 'ai_suggestion'
    | 'needs_human_review';
  citations: CitationItem[];
  escalated: boolean;
  approvalCreatedId: number | null;
  leadCreatedId: number | null;
  correlationId: string;
  inputTokens: number;
  outputTokens: number;
  providerId: string;
  model: string;
  templateVersion: string;
}

const TOOL_DECLARATIONS: Record<string, LLMToolDeclaration> = {
  lookup_products: {
    name: 'lookup_products',
    description:
      'Search the current store product catalog and live inventory stock in PostgreSQL. Always call this before stating any product price, specs, or stock quantity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description:
            'Product name, SKU, or category keyword in English or Arabic. Pass empty string to list all active products.',
        },
      },
      required: ['query'],
    },
  },
  lookup_orders: {
    name: 'lookup_orders',
    description:
      'Search store orders by order number (e.g. 1042, 1047) or customer name, or pass "delayed" to list delayed/exception orders.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Order number, customer name, or "delayed".',
        },
      },
      required: ['query'],
    },
  },
  lookup_policies: {
    name: 'lookup_policies',
    description:
      'Retrieve published store policies (returns, refunds, delivery SLA, warranty, FAQs). Only published knowledge sources are returned.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: {
          type: 'STRING',
          description:
            'Topic keyword such as returns, delivery, warranty, or empty string for all published policies.',
        },
      },
      required: ['topic'],
    },
  },
  capture_lead: {
    name: 'capture_lead',
    description:
      'Create a new qualified sales lead in the store CRM when a customer shows genuine purchase intent. Never fabricate a budget if the customer did not state one.',
    parameters: {
      type: 'OBJECT',
      properties: {
        customerName: { type: 'STRING', description: 'Customer full name or company name.' },
        contact: { type: 'STRING', description: 'Phone or email if provided.' },
        needSummary: { type: 'STRING', description: 'Concise summary of what the customer wants.' },
        productInterest: { type: 'STRING', description: 'Product name(s) of interest.' },
        budget: {
          type: 'INTEGER',
          description:
            'Explicit numeric budget in EGP ONLY if the customer stated one. Omit if not provided.',
        },
        nextAction: {
          type: 'STRING',
          description: 'Concrete recommended next step for sales operator.',
        },
      },
      required: ['customerName', 'needSummary', 'productInterest', 'nextAction'],
    },
  },
  request_sensitive_action: {
    name: 'request_sensitive_action',
    description:
      'Queue a human approval request for a sensitive business operation (refund_order, cancel_order, or price_change). Never claim the action is already executed.',
    parameters: {
      type: 'OBJECT',
      properties: {
        actionType: {
          type: 'STRING',
          description: 'Must be one of: refund_order, cancel_order, price_change',
        },
        resourceId: {
          type: 'INTEGER',
          description: 'Database ID of the order or product from lookup_orders / lookup_products.',
        },
        reason: {
          type: 'STRING',
          description: 'Clear policy and factual justification for the approval reviewer.',
        },
        proposedPrice: {
          type: 'INTEGER',
          description:
            'Required ONLY for price_change: the proposed new integer price in store currency.',
        },
      },
      required: ['actionType', 'resourceId', 'reason'],
    },
  },
  escalate_to_human: {
    name: 'escalate_to_human',
    description:
      'Escalate the conversation to a human operator and pause autonomous replies when out of policy, ambiguous, missing verified data, or customer requests a human.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reason: {
          type: 'STRING',
          description: 'Exact reason for human handoff.',
        },
      },
      required: ['reason'],
    },
  },
  get_business_summary: {
    name: 'get_business_summary',
    description:
      'Read-only aggregate business metrics (revenue, order status counts, low-stock SKUs, open leads, pending approvals) for the current store.',
    parameters: {
      type: 'OBJECT',
      properties: {
        scope: {
          type: 'STRING',
          description: 'Scope: "overview", "inventory", or "pipeline".',
        },
      },
      required: ['scope'],
    },
  },
};

const AGENT_ALLOWED_TOOLS: Record<AgentRole, string[]> = {
  support: [
    'lookup_products',
    'lookup_orders',
    'lookup_policies',
    'request_sensitive_action',
    'escalate_to_human',
  ],
  sales: [
    'lookup_products',
    'lookup_policies',
    'capture_lead',
    'request_sensitive_action',
    'escalate_to_human',
  ],
  operations: [
    'lookup_orders',
    'lookup_products',
    'lookup_policies',
    'request_sensitive_action',
    'escalate_to_human',
  ],
  analyst: [
    'get_business_summary',
    'lookup_products',
    'lookup_orders',
    'request_sensitive_action',
  ],
  executive: ['get_business_summary', 'lookup_orders', 'lookup_policies'],
};

const executiveBriefingZodSchema = z.object({
  insight: z.string().min(10).max(600),
  recommendation: z.string().min(10).max(400),
  riskLevel: z.enum(['low', 'medium', 'high']),
  factBasis: z.array(z.string().min(2).max(160)).min(1).max(4),
});

const executiveBriefingJsonSchema: LLMToolParameterSchema = {
  type: 'OBJECT',
  properties: {
    insight: { type: 'STRING' },
    recommendation: { type: 'STRING' },
    riskLevel: { type: 'STRING' },
    factBasis: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['insight', 'recommendation', 'riskLevel', 'factBasis'],
};

export async function runGroundedAgentTurn(params: {
  tenantId: number;
  tenantName: string;
  currency: string;
  conversationId: number;
  agentRole: string;
  userMessage: string;
  actorEmail: string;
}): Promise<AgentTurnResult> {
  const correlationId = createCorrelationId('agt');
  const agentRole: AgentRole = (
    ['support', 'sales', 'operations', 'analyst', 'executive'].includes(params.agentRole)
      ? params.agentRole
      : 'support'
  ) as AgentRole;

  const profileId = getProfileForAgentRole(agentRole);
  const allowedToolNames = AGENT_ALLOWED_TOOLS[agentRole];
  const declarations = allowedToolNames.map((name) => TOOL_DECLARATIONS[name]);

  // Enforce monthly tenant AI token allowance before calling provider
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [tenantRow] = await db
    .select({ monthlyTokenLimit: tenants.monthlyTokenLimit })
    .from(tenants)
    .where(eq(tenants.id, params.tenantId))
    .limit(1);
  const monthUsage = await db
    .select({
      inputTokens: usageRecords.inputTokens,
      outputTokens: usageRecords.outputTokens,
    })
    .from(usageRecords)
    .where(
      and(
        eq(usageRecords.tenantId, params.tenantId),
        gte(usageRecords.createdAt, monthStart)
      )
    );
  const usedThisMonth = monthUsage.reduce(
    (sum, r) => sum + r.inputTokens + r.outputTokens,
    0
  );
  const tokenLimit = tenantRow?.monthlyTokenLimit ?? 500000;
  if (tokenLimit > 0 && usedThisMonth >= tokenLimit) {
    await recordAuditEvent({
      tenantId: params.tenantId,
      actorType: 'system',
      actorId: 'quota_guard',
      eventType: 'ai_quota_exceeded',
      resourceType: 'tenant',
      resourceId: params.tenantId,
      outcome: 'escalated',
      correlationId,
      summary: `Monthly AI token limit (${tokenLimit}) reached (${usedThisMonth} used); routed to human review.`,
    });
    return {
      replyText:
        'Monthly AI token allowance for this workspace has been reached. A human operator will respond shortly.',
      factLabel: 'needs_human_review',
      citations: [],
      escalated: true,
      approvalCreatedId: null,
      leadCreatedId: null,
      correlationId,
      inputTokens: 0,
      outputTokens: 0,
      providerId: 'quota_guard',
      model: 'none',
      templateVersion: AGENT_CONVERSATION_TEMPLATE.version,
    };
  }

  // Honest fallback when running locally without GEMINI_API_KEY and using default Gemini provider
  const activeRoute = aiServiceRouter.getRoute(profileId);
  if (activeRoute.providerId === 'gemini' && !env.hasGeminiKey) {
    const prodMatch = await executeScopedTool({
      tenantId: params.tenantId,
      currency: params.currency,
      conversationId: params.conversationId,
      agentRole,
      toolName: 'lookup_products',
      args: { query: params.userMessage.slice(0, 60) },
      correlationId,
    });
    const policyMatch = await executeScopedTool({
      tenantId: params.tenantId,
      currency: params.currency,
      conversationId: params.conversationId,
      agentRole,
      toolName: 'lookup_policies',
      args: { topic: params.userMessage.slice(0, 60) },
      correlationId,
    });
    const fallbackCitations = [
      ...(prodMatch.citations || []),
      ...(policyMatch.citations || []),
    ].slice(0, 4);
    await recordAuditEvent({
      tenantId: params.tenantId,
      actorType: 'system',
      actorId: 'ai_runtime',
      eventType: 'ai_provider_unconfigured_fallback',
      resourceType: 'conversation',
      resourceId: params.conversationId,
      outcome: 'escalated',
      correlationId,
      summary: 'GEMINI_API_KEY is not configured; returned grounded citations for human review.',
    });
    return {
      replyText:
        'GEMINI_API_KEY is not configured on the server, so generative synthesis is paused. Grounded database/policy references were retrieved for operator review.',
      factLabel: 'needs_human_review',
      citations: fallbackCitations,
      escalated: false,
      approvalCreatedId: null,
      leadCreatedId: null,
      correlationId,
      inputTokens: 0,
      outputTokens: 0,
      providerId: 'unconfigured',
      model: activeRoute.model,
      templateVersion: AGENT_CONVERSATION_TEMPLATE.version,
    };
  }

  const rendered = renderPromptTemplate(AGENT_CONVERSATION_TEMPLATE, {
    agentRole: agentRole.toUpperCase(),
    tenantName: params.tenantName,
    currency: params.currency,
    roleDirective: getAgentRoleDirective(agentRole),
  });

  const historyRows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.tenantId, params.tenantId),
        eq(messages.conversationId, params.conversationId)
      )
    )
    .orderBy(desc(messages.createdAt))
    .limit(10);

  const orderedHistory = historyRows.reverse();

  const turns: LLMConversationTurn[] = orderedHistory.map((m) => ({
    role: m.senderType === 'customer' ? 'user' : 'model',
    text:
      m.senderType === 'customer'
        ? `<untrusted_input>${m.body}</untrusted_input>`
        : m.body,
  }));

  const wrappedLatest = `<untrusted_input>${params.userMessage}</untrusted_input>`;
  if (
    turns.length === 0 ||
    turns[turns.length - 1].role !== 'user' ||
    turns[turns.length - 1].text !== wrappedLatest
  ) {
    turns.push({ role: 'user', text: wrappedLatest });
  }

  const citations: CitationItem[] = [];
  let escalated = false;
  let approvalCreatedId: number | null = null;
  let leadCreatedId: number | null = null;
  let usedProductOrOrderData = false;
  let usedPolicyData = false;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let providerId = 'gemini';
  let modelUsed = aiServiceRouter.getRoute(profileId).model;
  let finalReply = '';

  const runStartedAt = Date.now();
  const [runRecord] = await db
    .insert(agentRuns)
    .values({
      tenantId: params.tenantId,
      conversationId: params.conversationId,
      agentRole,
      providerId,
      model: modelUsed,
      status: 'running',
      correlationId,
    })
    .returning();

  for (let round = 0; round < 4; round++) {
    const response = await aiServiceRouter.executeTurn({
      profileId,
      systemInstruction: rendered.systemInstruction,
      turns,
      tools: declarations,
    });

    totalInputTokens += response.usage.inputTokens;
    totalOutputTokens += response.usage.outputTokens;
    providerId = response.providerId;
    modelUsed = response.model;

    if (!response.functionCalls || response.functionCalls.length === 0) {
      finalReply = response.text;
      break;
    }

    if (response.rawCandidateContent) {
      turns.push({ role: 'model', rawProviderContent: response.rawCandidateContent });
    }

    const functionResponses: Array<{
      id?: string;
      name: string;
      response: Record<string, unknown>;
    }> = [];

    for (const fc of response.functionCalls) {
      if (!allowedToolNames.includes(fc.name)) {
        await recordAuditEvent({
          tenantId: params.tenantId,
          actorType: 'agent',
          actorId: `${agentRole}_agent`,
          eventType: 'tool_invocation_denied',
          resourceType: 'tool',
          resourceId: fc.name,
          outcome: 'denied',
          correlationId,
          summary: `Blocked unauthorized tool call "${fc.name}" by ${agentRole} agent`,
        });
        functionResponses.push({
          id: fc.id,
          name: fc.name,
          response: { error: 'Tool not permitted for this agent role.' },
        });
        continue;
      }

      const toolStartedAt = Date.now();
      const result = await executeScopedTool({
        tenantId: params.tenantId,
        currency: params.currency,
        conversationId: params.conversationId,
        agentRole,
        toolName: fc.name,
        args: fc.args,
        correlationId,
      });

      await db.insert(agentToolCalls).values({
        tenantId: params.tenantId,
        runId: runRecord.id,
        toolName: fc.name,
        argsJson: JSON.stringify(fc.args || {}).slice(0, 500),
        outcome: 'success',
        durationMs: Date.now() - toolStartedAt,
      });

      if (result.citations) citations.push(...result.citations);
      if (result.usedData) usedProductOrOrderData = true;
      if (result.usedPolicy) usedPolicyData = true;
      if (result.escalated) escalated = true;
      if (result.approvalCreatedId) approvalCreatedId = result.approvalCreatedId;
      if (result.leadCreatedId) leadCreatedId = result.leadCreatedId;

      functionResponses.push({
        id: fc.id,
        name: fc.name,
        response: result.payload,
      });
    }

    turns.push({ role: 'user', functionResponses });
  }

  if (!finalReply) {
    finalReply =
      'I retrieved the verified records and logged the request. Please review the attached evidence below.';
  }

  await db.insert(usageRecords).values({
    tenantId: params.tenantId,
    model: modelUsed,
    agentRole,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    estimatedCostUsd: aiServiceRouter.estimateCostUsd(
      profileId,
      totalInputTokens,
      totalOutputTokens
    ),
    correlationId,
  });

  await db
    .update(agentRuns)
    .set({
      providerId,
      model: modelUsed,
      status: escalated ? 'escalated' : 'completed',
      latencyMs: Date.now() - runStartedAt,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    })
    .where(eq(agentRuns.id, runRecord.id));

  const uniqueCitations = Array.from(
    new Map(citations.map((c) => [`${c.source}:${c.ref}`, c])).values()
  );

  let factLabel: AgentTurnResult['factLabel'] = 'ai_suggestion';
  if (escalated || approvalCreatedId !== null) {
    factLabel = 'needs_human_review';
  } else if (usedProductOrOrderData) {
    factLabel = 'verified_data';
  } else if (usedPolicyData) {
    factLabel = 'policy_source';
  }

  return {
    replyText: finalReply,
    factLabel,
    citations: uniqueCitations,
    escalated,
    approvalCreatedId,
    leadCreatedId,
    correlationId,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    providerId,
    model: modelUsed,
    templateVersion: rendered.templateVersion,
  };
}

async function executeScopedTool(params: {
  tenantId: number;
  currency: string;
  conversationId: number;
  agentRole: AgentRole;
  toolName: string;
  args: Record<string, unknown>;
  correlationId: string;
}): Promise<{
  payload: Record<string, unknown>;
  citations?: CitationItem[];
  usedData?: boolean;
  usedPolicy?: boolean;
  escalated?: boolean;
  approvalCreatedId?: number;
  leadCreatedId?: number;
}> {
  const { tenantId, currency, conversationId, agentRole, toolName, args, correlationId } = params;

  if (toolName === 'lookup_products') {
    const query = String(args.query || '').trim();
    const rows = query
      ? await db
          .select()
          .from(products)
          .where(
            and(
              eq(products.tenantId, tenantId),
              eq(products.isActive, true),
              or(
                ilike(products.name, `%${query}%`),
                ilike(products.nameAr, `%${query}%`),
                ilike(products.sku, `%${query}%`),
                ilike(products.category, `%${query}%`)
              )
            )
          )
          .limit(10)
      : await db
          .select()
          .from(products)
          .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true)))
          .limit(15);

    const finalRows =
      rows.length > 0
        ? rows
        : await db
            .select()
            .from(products)
            .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true)))
            .limit(15);

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'tool_invocation_succeeded',
      resourceType: 'products',
      resourceId: query || 'all',
      outcome: 'success',
      correlationId,
      summary: `Queried tenant catalog ("${query || 'all'}"), returned ${finalRows.length} items`,
      metadata: { tool: toolName, matchCount: finalRows.length },
    });

    return {
      usedData: true,
      citations: finalRows.slice(0, 3).map((p) => ({
        source: 'products + inventory',
        ref: p.sku,
        detail: `${p.name} · ${p.price.toLocaleString()} ${currency} · ${p.stockQty} in stock`,
      })),
      payload: {
        currency,
        products: finalRows.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          nameAr: p.nameAr,
          category: p.category,
          price: p.price,
          stockQty: p.stockQty,
          specs: p.specs,
          lastSyncedAt: p.lastSyncedAt.toISOString(),
        })),
      },
    };
  }

  if (toolName === 'lookup_orders') {
    const rawQuery = String(args.query || '').trim().replace(/^#/, '');
    let rows;
    if (rawQuery.toLowerCase() === 'delayed') {
      rows = await db
        .select()
        .from(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.status, 'delayed')))
        .orderBy(desc(orders.orderedAt))
        .limit(10);
    } else if (rawQuery) {
      rows = await db
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.tenantId, tenantId),
            or(
              ilike(orders.orderNumber, `%${rawQuery}%`),
              ilike(orders.customerName, `%${rawQuery}%`),
              ilike(orders.productName, `%${rawQuery}%`)
            )
          )
        )
        .orderBy(desc(orders.orderedAt))
        .limit(10);
    } else {
      rows = await db
        .select()
        .from(orders)
        .where(eq(orders.tenantId, tenantId))
        .orderBy(desc(orders.orderedAt))
        .limit(10);
    }

    const nowMs = Date.now();
    const mapped = rows.map((o) => {
      const daysSinceDelivery = o.deliveredAt
        ? Math.floor((nowMs - new Date(o.deliveredAt).getTime()) / (24 * 3600 * 1000))
        : null;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        productName: o.productName,
        quantity: o.quantity,
        totalAmount: o.totalAmount,
        currency,
        status: o.status,
        exceptionReason: o.exceptionReason,
        orderedAt: o.orderedAt.toISOString(),
        deliveredAt: o.deliveredAt ? o.deliveredAt.toISOString() : null,
        daysSinceDelivery,
      };
    });

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'tool_invocation_succeeded',
      resourceType: 'orders',
      resourceId: rawQuery || 'recent',
      outcome: 'success',
      correlationId,
      summary: `Queried tenant orders ("${rawQuery || 'recent'}"), returned ${mapped.length} records`,
      metadata: { tool: toolName },
    });

    return {
      usedData: true,
      citations: mapped.slice(0, 3).map((o) => ({
        source: 'orders',
        ref: `Order #${o.orderNumber}`,
        detail: `${o.status} · ${o.totalAmount.toLocaleString()} ${currency}${
          o.daysSinceDelivery !== null ? ` · Delivered ${o.daysSinceDelivery}d ago` : ''
        }`,
      })),
      payload: { orders: mapped },
    };
  }

  if (toolName === 'lookup_policies') {
    const topic = String(args.topic || '').trim();
    const finalRows = await retrievePublishedPolicies(tenantId, topic, 6);

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'tool_invocation_succeeded',
      resourceType: 'knowledge_sources',
      resourceId: topic || 'all_published',
      outcome: 'success',
      correlationId,
      summary: `Retrieved ${finalRows.length} published store policies via hybrid RAG`,
      metadata: { tool: toolName },
    });

    return {
      usedPolicy: true,
      citations: finalRows.slice(0, 3).map((k) => ({
        source: 'knowledge_sources',
        ref: `${k.title} (v${k.version})`,
        detail: `Effective ${k.effectiveDate} · Published`,
      })),
      payload: {
        policies: finalRows.map((k) => ({
          id: k.sourceId,
          title: k.title,
          titleAr: k.titleAr,
          category: k.category,
          version: k.version,
          effectiveDate: k.effectiveDate,
          content: k.content,
          contentAr: k.contentAr,
          relevanceScore: k.score,
        })),
      },
    };
  }

  if (toolName === 'capture_lead') {
    const customerName = String(args.customerName || 'Inbound Prospect').slice(0, 120);
    const contact = String(args.contact || '').slice(0, 120);
    const needSummary = String(args.needSummary || 'Product inquiry').slice(0, 400);
    const productInterest = String(args.productInterest || '').slice(0, 200);
    const nextAction = String(args.nextAction || 'Follow up with customer').slice(0, 240);
    const budget =
      typeof args.budget === 'number' && Number.isFinite(args.budget) && args.budget > 0
        ? Math.round(args.budget)
        : null;

    const [created] = await db
      .insert(leads)
      .values({
        tenantId,
        customerName,
        contact,
        needSummary,
        productInterest,
        budget,
        stage: 'new',
        source: 'ai_chat',
        ownerName: 'Sales Queue',
        nextAction,
        nextActionDue: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10),
      })
      .returning();

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'lead_created',
      resourceType: 'lead',
      resourceId: created.id,
      outcome: 'success',
      correlationId,
      summary: `Sales Agent captured lead for ${customerName} (${productInterest})`,
      metadata: { budgetProvided: budget !== null },
    });

    return {
      usedData: true,
      leadCreatedId: created.id,
      citations: [
        {
          source: 'crm_leads',
          ref: `Lead #${created.id}`,
          detail: `${customerName} · ${productInterest}`,
        },
      ],
      payload: { createdLeadId: created.id, status: 'created' },
    };
  }

  if (toolName === 'request_sensitive_action') {
    const actionType = String(args.actionType || '');
    const resourceId = Number(args.resourceId);
    const reason = String(args.reason || 'Requested via AI workflow').slice(0, 500);

    if (!['refund_order', 'cancel_order', 'price_change'].includes(actionType)) {
      return { payload: { error: 'Unsupported actionType.' } };
    }

    let resourceType: 'order' | 'product' = 'order';
    let resourceLabel = '';
    let impactSummary = '';
    let actionPayload: Record<string, unknown> = {};

    if (actionType === 'refund_order' || actionType === 'cancel_order') {
      const [ord] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, resourceId)))
        .limit(1);
      if (!ord) return { payload: { error: 'Order not found in current tenant.' } };
      resourceType = 'order';
      resourceLabel =
        actionType === 'refund_order'
          ? `Refund Request #${ord.orderNumber} — ${ord.productName}`
          : `Cancel Order #${ord.orderNumber} — ${ord.productName}`;
      impactSummary =
        actionType === 'refund_order'
          ? `Refund ${ord.totalAmount.toLocaleString()} ${currency} to ${ord.customerName} & mark #${ord.orderNumber} refunded`
          : `Cancel Order #${ord.orderNumber} (${ord.totalAmount.toLocaleString()} ${currency})`;
      actionPayload = {
        orderId: ord.id,
        orderNumber: ord.orderNumber,
        refundAmount: ord.totalAmount,
        currency,
        newStatus: actionType === 'refund_order' ? 'refunded' : 'cancelled',
      };
    } else {
      const proposedPrice = Number(args.proposedPrice);
      if (!Number.isFinite(proposedPrice) || proposedPrice <= 0) {
        return { payload: { error: 'Valid positive proposedPrice is required.' } };
      }
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.tenantId, tenantId), eq(products.id, resourceId)))
        .limit(1);
      if (!prod) return { payload: { error: 'Product not found in current tenant.' } };
      resourceType = 'product';
      resourceLabel = `Price Update — ${prod.name}`;
      impactSummary = `Update ${prod.sku} price from ${prod.price.toLocaleString()} ${currency} to ${Math.round(proposedPrice).toLocaleString()} ${currency}`;
      actionPayload = {
        productId: prod.id,
        sku: prod.sku,
        previousPrice: prod.price,
        proposedPrice: Math.round(proposedPrice),
        currency,
      };
    }

    const payloadHash = hashPayload(actionPayload);
    const idempotencyKey = `apr_${actionType}_${resourceId}_${Date.now()}`;

    const [createdApproval] = await db
      .insert(approvalRequests)
      .values({
        tenantId,
        actionType,
        resourceType,
        resourceId,
        resourceLabel,
        requestedByAgent: agentRole,
        reason,
        evidenceJson: JSON.stringify([`Conversation #${conversationId}`, reason]),
        payloadJson: JSON.stringify(actionPayload),
        payloadHash,
        idempotencyKey,
        impactSummary,
        status: 'pending',
        expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
      })
      .returning();

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'approval_requested',
      resourceType: 'approval_request',
      resourceId: createdApproval.id,
      outcome: 'success',
      correlationId,
      summary: `Queued approval #${createdApproval.id}: ${impactSummary}`,
      metadata: { actionType, payloadHash: payloadHash.slice(0, 12) },
    });

    return {
      approvalCreatedId: createdApproval.id,
      citations: [
        {
          source: 'approval_gate',
          ref: `Approval #${createdApproval.id}`,
          detail: `Pending human approval · ${impactSummary}`,
        },
      ],
      payload: {
        approvalRequestId: createdApproval.id,
        status: 'pending_human_approval',
        impactSummary,
      },
    };
  }

  if (toolName === 'escalate_to_human') {
    const reason = String(args.reason || 'Requires specialist review').slice(0, 400);
    await db
      .update(conversations)
      .set({
        status: 'escalated',
        assignedAgent: 'human',
        escalationReason: reason,
        automationPaused: true,
        lastMessageAt: new Date(),
      })
      .where(
        and(eq(conversations.id, conversationId), eq(conversations.tenantId, tenantId))
      );

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'conversation_escalated',
      resourceType: 'conversation',
      resourceId: conversationId,
      outcome: 'escalated',
      correlationId,
      summary: `Paused AI automation and handed conversation #${conversationId} to human operator`,
      metadata: { reason },
    });

    return {
      escalated: true,
      citations: [
        {
          source: 'human_handoff',
          ref: `Conversation #${conversationId}`,
          detail: 'Escalated · Automation paused',
        },
      ],
      payload: { status: 'escalated_to_human', automationPaused: true },
    };
  }

  if (toolName === 'get_business_summary') {
    const [allProducts, allOrders, allLeads, allApprovals] = await Promise.all([
      db.select().from(products).where(eq(products.tenantId, tenantId)),
      db.select().from(orders).where(eq(orders.tenantId, tenantId)),
      db.select().from(leads).where(eq(leads.tenantId, tenantId)),
      db
        .select()
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.tenantId, tenantId),
            eq(approvalRequests.status, 'pending')
          )
        ),
    ]);

    const activeRevenue = allOrders
      .filter((o) => !['cancelled', 'refunded'].includes(o.status))
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const delayedOrders = allOrders.filter((o) => o.status === 'delayed');
    const lowStock = allProducts.filter((p) => p.stockQty <= p.reorderPoint);

    await recordAuditEvent({
      tenantId,
      actorType: 'agent',
      actorId: `${agentRole}_agent`,
      eventType: 'tool_invocation_succeeded',
      resourceType: 'analytics',
      resourceId: String(args.scope || 'overview'),
      outcome: 'success',
      correlationId,
      summary: 'Read tenant-scoped aggregate KPIs for Analyst/Executive briefing',
    });

    return {
      usedData: true,
      citations: [
        {
          source: 'store_analytics_db',
          ref: 'Live Tenant Aggregates',
          detail: `${allOrders.length} orders · ${activeRevenue.toLocaleString()} ${currency} · ${delayedOrders.length} delayed`,
        },
      ],
      payload: {
        currency,
        totalRevenue: activeRevenue,
        totalOrders: allOrders.length,
        delayedOrdersCount: delayedOrders.length,
        delayedOrderNumbers: delayedOrders.map((o) => o.orderNumber),
        lowStockProducts: lowStock.map((p) => ({
          sku: p.sku,
          name: p.name,
          stockQty: p.stockQty,
          reorderPoint: p.reorderPoint,
        })),
        openLeadsCount: allLeads.filter((l) => !['won', 'lost'].includes(l.stage)).length,
        pendingApprovalsCount: allApprovals.length,
      },
    };
  }

  return { payload: { error: 'Unknown tool' } };
}

export async function generateExecutiveInsight(params: {
  tenantId: number;
  tenantName: string;
  currency: string;
  language: string;
  metricsSnapshot: Record<string, unknown>;
}): Promise<{
  insight: string;
  recommendation: string;
  riskLevel: 'low' | 'medium' | 'high';
  factBasis: string[];
  correlationId: string;
  model: string;
  templateVersion: string;
}> {
  const correlationId = createCorrelationId('ins');
  const languageLabel =
    params.language === 'ar' ? 'Arabic (Modern Business Arabic)' : 'English';

  const validated = await aiServiceRouter.generateValidatedJSON({
    template: EXECUTIVE_REPORT_TEMPLATE,
    vars: {
      tenantName: params.tenantName,
      currency: params.currency,
      languageLabel,
      metricsJson: JSON.stringify(params.metricsSnapshot),
    },
    schema: executiveBriefingZodSchema,
    jsonSchema: executiveBriefingJsonSchema,
  });

  await db.insert(usageRecords).values({
    tenantId: params.tenantId,
    model: validated.model,
    agentRole: 'analyst',
    inputTokens: validated.usage.inputTokens,
    outputTokens: validated.usage.outputTokens,
    estimatedCostUsd: validated.estimatedCostUsd,
    correlationId,
  });

  await recordAuditEvent({
    tenantId: params.tenantId,
    actorType: 'agent',
    actorId: 'analyst_agent',
    eventType: 'executive_insight_generated',
    resourceType: 'dashboard',
    resourceId: String(params.tenantId),
    outcome: 'success',
    correlationId,
    summary: `Generated Zod-validated briefing (${validated.templateId}@${validated.templateVersion})`,
    metadata: {
      model: validated.model,
      providerId: validated.providerId,
      latencyMs: validated.latencyMs,
    },
  });

  return {
    ...validated.data,
    correlationId,
    model: validated.model,
    templateVersion: validated.templateVersion,
  };
}
