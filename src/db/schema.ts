import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  language: text('language').notNull().default('en'),
  theme: text('theme').notNull().default('dark'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tenants = pgTable('tenants', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameAr: text('name_ar').notNull().default(''),
  industry: text('industry').notNull().default('electronics_retail'),
  currency: text('currency').notNull().default('EGP'),
  plan: text('plan').notNull().default('growth'),
  monthlyTokenLimit: integer('monthly_token_limit').notNull().default(500000),
  delayThresholdHours: integer('delay_threshold_hours').notNull().default(48),
  isSampleData: boolean('is_sample_data').notNull().default(false),
  webhookSecretHash: text('webhook_secret_hash').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const memberships = pgTable(
  'memberships',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' }),
    invitedEmail: text('invited_email').notNull(),
    memberName: text('member_name').notNull().default(''),
    role: text('role').notNull().default('support'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_memberships_tenant').on(table.tenantId),
    index('idx_memberships_user').on(table.userId),
  ]
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull(),
    name: text('name').notNull(),
    nameAr: text('name_ar').notNull().default(''),
    category: text('category').notNull().default('Electronics'),
    price: integer('price').notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    reorderPoint: integer('reorder_point').notNull().default(5),
    specs: text('specs').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    sourceName: text('source_name').notNull().default('catalog_db'),
    lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_products_tenant_sku').on(table.tenantId, table.sku),
    index('idx_products_tenant').on(table.tenantId),
  ]
);

export const knowledgeSources = pgTable(
  'knowledge_sources',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    titleAr: text('title_ar').notNull().default(''),
    category: text('category').notNull().default('faq'),
    content: text('content').notNull(),
    contentAr: text('content_ar').notNull().default(''),
    version: integer('version').notNull().default(1),
    status: text('status').notNull().default('published'),
    effectiveDate: text('effective_date').notNull().default('2026-12-01'),
    updatedBy: text('updated_by').notNull().default('system'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_knowledge_tenant').on(table.tenantId)]
);

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    channel: text('channel').notNull().default('web'),
    totalOrders: integer('total_orders').notNull().default(0),
    totalSpent: integer('total_spent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_customers_tenant').on(table.tenantId)]
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    orderNumber: text('order_number').notNull(),
    customerId: integer('customer_id').references(() => customers.id, {
      onDelete: 'set null',
    }),
    customerName: text('customer_name').notNull(),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    productName: text('product_name').notNull(),
    quantity: integer('quantity').notNull().default(1),
    totalAmount: integer('total_amount').notNull(),
    status: text('status').notNull().default('pending'),
    exceptionReason: text('exception_reason').notNull().default(''),
    orderedAt: timestamp('ordered_at').defaultNow().notNull(),
    deliveredAt: timestamp('delivered_at'),
    lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_orders_tenant_num').on(table.tenantId, table.orderNumber),
    index('idx_orders_tenant').on(table.tenantId),
  ]
);

export const leads = pgTable(
  'leads',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    customerName: text('customer_name').notNull(),
    contact: text('contact').notNull().default(''),
    needSummary: text('need_summary').notNull(),
    productInterest: text('product_interest').notNull().default(''),
    budget: integer('budget'),
    stage: text('stage').notNull().default('new'),
    source: text('source').notNull().default('ai_chat'),
    ownerName: text('owner_name').notNull().default('Unassigned'),
    nextAction: text('next_action').notNull().default('Review inquiry'),
    nextActionDue: text('next_action_due').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_leads_tenant').on(table.tenantId)]
);

export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id').references(() => customers.id, {
      onDelete: 'set null',
    }),
    customerName: text('customer_name').notNull(),
    channel: text('channel').notNull().default('web_chat'),
    status: text('status').notNull().default('open'),
    assignedAgent: text('assigned_agent').notNull().default('support'),
    escalationReason: text('escalation_reason').notNull().default(''),
    automationPaused: boolean('automation_paused').notNull().default(false),
    lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_conversations_tenant').on(table.tenantId)]
);

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderType: text('sender_type').notNull(),
    senderName: text('sender_name').notNull(),
    body: text('body').notNull(),
    factLabel: text('fact_label').notNull().default('verified_data'),
    citationsJson: text('citations_json').notNull().default('[]'),
    isApprovedToSend: boolean('is_approved_to_send').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_messages_tenant_conv').on(table.tenantId, table.conversationId),
  ]
);

export const approvalRequests = pgTable(
  'approval_requests',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    actionType: text('action_type').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: integer('resource_id').notNull(),
    resourceLabel: text('resource_label').notNull(),
    requestedByAgent: text('requested_by_agent').notNull(),
    reason: text('reason').notNull(),
    evidenceJson: text('evidence_json').notNull().default('[]'),
    payloadJson: text('payload_json').notNull(),
    payloadHash: text('payload_hash').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    impactSummary: text('impact_summary').notNull(),
    status: text('status').notNull().default('pending'),
    decidedByEmail: text('decided_by_email').notNull().default(''),
    decisionNote: text('decision_note').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    decidedAt: timestamp('decided_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_approvals_tenant').on(table.tenantId)]
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    actorType: text('actor_type').notNull(),
    actorId: text('actor_id').notNull(),
    eventType: text('event_type').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    outcome: text('outcome').notNull(),
    correlationId: text('correlation_id').notNull(),
    summary: text('summary').notNull(),
    metadataJson: text('metadata_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_tenant').on(table.tenantId)]
);

export const usageRecords = pgTable(
  'usage_records',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    model: text('model').notNull(),
    agentRole: text('agent_role').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    estimatedCostUsd: text('estimated_cost_usd').notNull().default('0.0000'),
    correlationId: text('correlation_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_usage_tenant').on(table.tenantId)]
);

export const webhookReceipts = pgTable(
  'webhook_receipts',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    eventType: text('event_type').notNull(),
    status: text('status').notNull().default('processed'),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
  },
  (table) => [index('idx_webhook_tenant').on(table.tenantId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(memberships),
}));

export const tenantsRelations = relations(tenants, ({ many }) => ({
  memberships: many(memberships),
  products: many(products),
  knowledgeSources: many(knowledgeSources),
  customers: many(customers),
  orders: many(orders),
  leads: many(leads),
  conversations: many(conversations),
  approvalRequests: many(approvalRequests),
  auditEvents: many(auditEvents),
  usageRecords: many(usageRecords),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  tenant: one(tenants, {
    fields: [memberships.tenantId],
    references: [tenants.id],
  }),
  user: one(users, {
    fields: [memberships.userId],
    references: [users.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ many }) => ({
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));
