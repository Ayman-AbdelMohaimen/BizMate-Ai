export type Language = 'en' | 'ar';
export type ThemeMode = 'dark' | 'light';

export type NavSection =
  | 'overview'
  | 'workspace'
  | 'leads'
  | 'orders'
  | 'products'
  | 'knowledge'
  | 'approvals'
  | 'settings';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  language: Language;
  theme: ThemeMode;
}

export interface WorkspaceSummary {
  tenantId: number;
  slug: string;
  name: string;
  nameAr: string;
  industry: string;
  currency: string;
  plan: string;
  monthlyTokenLimit: number;
  delayThresholdHours: number;
  isSampleData: boolean;
  role: string;
}

export interface ProductItem {
  id: number;
  tenantId: number;
  sku: string;
  name: string;
  nameAr: string;
  category: string;
  price: number;
  stockQty: number;
  reorderPoint: number;
  specs: string;
  imageUrl: string;
  sourceName: string;
  lastSyncedAt: string;
  isActive: boolean;
}

export interface OrderItem {
  id: number;
  tenantId: number;
  orderNumber: string;
  customerName: string;
  productId: number | null;
  productName: string;
  quantity: number;
  totalAmount: number;
  status: string;
  exceptionReason: string;
  orderedAt: string;
  deliveredAt: string | null;
  lastSyncedAt: string;
}

export interface LeadItem {
  id: number;
  tenantId: number;
  customerName: string;
  contact: string;
  needSummary: string;
  productInterest: string;
  budget: number | null;
  stage: 'new' | 'qualified' | 'offer' | 'won' | 'lost';
  source: string;
  ownerName: string;
  nextAction: string;
  nextActionDue: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeSourceItem {
  id: number;
  tenantId: number;
  title: string;
  titleAr: string;
  category: string;
  content: string;
  contentAr: string;
  version: number;
  status: 'published' | 'draft' | 'archived';
  effectiveDate: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ConversationItem {
  id: number;
  tenantId: number;
  customerName: string;
  channel: string;
  status: string;
  assignedAgent: string;
  escalationReason: string;
  automationPaused: boolean;
  lastMessageAt: string;
  createdAt: string;
}

export interface CitationItem {
  source: string;
  ref: string;
  detail: string;
}

export interface MessageItem {
  id: number;
  conversationId: number;
  senderType: 'customer' | 'ai_draft' | 'ai_sent' | 'operator' | 'system';
  senderName: string;
  body: string;
  factLabel: string;
  citationsJson: string;
  isApprovedToSend: boolean;
  createdAt: string;
}

export interface ApprovalItem {
  id: number;
  tenantId: number;
  actionType: string;
  resourceType: string;
  resourceId: number;
  resourceLabel: string;
  requestedByAgent: string;
  reason: string;
  evidenceJson: string;
  payloadJson: string;
  payloadHash: string;
  idempotencyKey: string;
  impactSummary: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'executed' | 'failed';
  decidedByEmail: string;
  decisionNote: string;
  expiresAt: string;
  decidedAt: string | null;
  createdAt: string;
}

export interface AuditEventItem {
  id: number;
  tenantId: number;
  actorType: string;
  actorId: string;
  eventType: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  correlationId: string;
  summary: string;
  metadataJson: string;
  createdAt: string;
}

export interface UsageRecordItem {
  id: number;
  model: string;
  agentRole: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: string;
  correlationId: string;
  createdAt: string;
}

export interface TeamMemberItem {
  id: number;
  tenantId: number;
  userId: number | null;
  invitedEmail: string;
  memberName: string;
  role: string;
  status: string;
  createdAt: string;
}

export interface DashboardPayload {
  tenant: WorkspaceSummary;
  role: string;
  kpis: {
    totalSales: number;
    totalOrders: number;
    totalCustomers: number;
    openLeads: number;
    delayedOrdersCount: number;
    pendingApprovalsCount: number;
    lowStockCount: number;
    escalatedConversationsCount: number;
  };
  salesSeries: Array<{ label: string; sales: number; orders: number }>;
  topProducts: Array<{
    name: string;
    sku: string;
    revenue: number;
    units: number;
    imageUrl: string;
    stockQty: number;
  }>;
  recentOrders: OrderItem[];
  delayedOrders: OrderItem[];
  pendingApprovals: ApprovalItem[];
  leadStages: {
    new: number;
    qualified: number;
    offer: number;
    won: number;
    lost: number;
  };
  recentAudit: AuditEventItem[];
  usage: {
    totalTokens: number;
    monthlyTokenLimit: number;
    totalEstimatedCostUsd: string;
    runsCount: number;
  };
}
