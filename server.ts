import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import express from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { DatabaseNotConfiguredError, db, ensureDbReady } from './src/db/index.ts';
import { runMigrations } from './src/db/migrate.ts';
import {
  approvalRequests,
  auditEvents,
  automationJobs,
  channelConnections,
  conversations,
  customers,
  knowledgeSources,
  leads,
  leadStageHistory,
  memberships,
  messages,
  orders,
  products,
  tenants,
  usageRecords,
  users,
} from './src/db/schema.ts';
import {
  requireAuth,
  requireRole,
  requireTenantContext,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { ensureUserWorkspaces } from './src/server/seed-tenant.ts';
import { createCorrelationId, hashPayload, recordAuditEvent } from './src/server/audit.ts';
import { env } from './src/server/env.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/server/auth-native.ts';
import { isFirebaseAdminEnabled } from './src/lib/firebase-admin.ts';
import { syncKnowledgeChunksForSource } from './src/server/rag.ts';
import {
  checkAndRecordWebhookIdempotency,
  deriveTenantWebhookKey,
  enqueueAutomationJob,
  scanAndFlagDelayedOrders,
  verifyWebhookSignatureAndWindow,
} from './src/server/automation.ts';
import {
  generateExecutiveInsight,
  runGroundedAgentTurn,
} from './src/server/ai-orchestrator.ts';

const PORT = env.PORT;
export const app = express();

// Security headers (defense-in-depth)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Lightweight in-memory sliding-window rate limiter for auth, AI, and webhook routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (env.NODE_ENV === 'test') return next();
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    existing.count += 1;
    return next();
  };
}

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  })
);

app.get('/api/health', async (_req, res) => {
  try {
    await ensureDbReady();
    await db.select({ id: tenants.id }).from(tenants).limit(1);
    res.json({
      status: 'ok',
      service: 'bizmate-ai',
      db: 'connected',
      geminiConfigured: env.hasGeminiKey,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return res.status(503).json({
        status: 'misconfigured',
        service: 'bizmate-ai',
        db: 'unconfigured',
        missingEnv: env.missingProductionEnv,
      });
    }
    return res.status(503).json({ status: 'degraded', service: 'bizmate-ai', db: 'unavailable' });
  }
});

// ============================================================
// AUTH & MULTI-TENANT WORKSPACE CONTEXT
// ============================================================

app.get('/api/auth/providers', (_req, res) => {
  res.json({
    native: true,
    firebase: isFirebaseAdminEnabled,
    supabaseAuth: Boolean(env.SUPABASE_JWT_SECRET),
    geminiConfigured: env.hasGeminiKey,
    dbConfigured: env.hasExternalPostgres || !env.isVercel,
    missingEnv: env.missingProductionEnv,
  });
});

const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(100),
});

app.post('/api/auth/register', rateLimit(20, 60_000), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email, display name, and password (8+ chars) are required' });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();
  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const uid = `native_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        passwordHash: hashPassword(parsed.data.password),
        displayName,
      })
      .returning();

    const token = signSessionToken({
      uid: created.uid,
      email: created.email,
      displayName: created.displayName,
    });

    return res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        displayName: created.displayName,
        language: created.language,
        theme: created.theme,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Failed to register user' });
  }
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

app.post('/api/auth/login', rateLimit(30, 60_000), async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email and password are required' });
  }

  const email = parsed.data.email.trim().toLowerCase();
  try {
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!userRow || !userRow.passwordHash || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signSessionToken({
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
    });

    return res.json({
      token,
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
        language: userRow.language,
        theme: userRow.theme,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Failed to sign in' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    await ensureUserWorkspaces(authUser);

    const workspaceRows = await db
      .select({
        membership: memberships,
        tenant: tenants,
      })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
      .where(and(eq(memberships.userId, authUser.id), eq(memberships.status, 'active')));

    const workspaces = workspaceRows.map((r) => ({
      tenantId: r.tenant.id,
      slug: r.tenant.slug,
      name: r.tenant.name,
      nameAr: r.tenant.nameAr,
      industry: r.tenant.industry,
      currency: r.tenant.currency,
      plan: r.tenant.plan,
      monthlyTokenLimit: r.tenant.monthlyTokenLimit,
      delayThresholdHours: r.tenant.delayThresholdHours,
      isSampleData: r.tenant.isSampleData,
      role: r.membership.role,
    }));

    return res.json({
      user: authUser,
      workspaces,
    });
  } catch (error) {
    console.error('Error in /api/auth/me:', error);
    return res.status(500).json({ error: 'Failed to load authenticated profile' });
  }
});

const preferencesSchema = z.object({
  language: z.enum(['en', 'ar']).optional(),
  theme: z.enum(['dark', 'light']).optional(),
});

app.patch('/api/auth/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid preferences payload' });
  }
  try {
    const updates: Partial<{ language: string; theme: string }> = {};
    if (parsed.data.language) updates.language = parsed.data.language;
    if (parsed.data.theme) updates.theme = parsed.data.theme;
    if (Object.keys(updates).length === 0) {
      return res.json({ user: req.authUser });
    }
    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, req.authUser!.id))
      .returning();
    return res.json({ user: updated });
  } catch (error) {
    console.error('Failed to update preferences:', error);
    return res.status(500).json({ error: 'Failed to save user preferences' });
  }
});

const createTenantSchema = z.object({
  name: z.string().min(2).max(100),
  nameAr: z.string().max(100).optional().default(''),
  currency: z.enum(['EGP', 'SAR', 'AED', 'USD']).optional().default('EGP'),
  plan: z.enum(['starter', 'growth', 'business']).optional().default('growth'),
});

app.post('/api/tenants', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createTenantSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid workspace fields', details: parsed.error.flatten() });
  }

  try {
    const slugBase = parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const slug = `${slugBase || 'store'}-${crypto.randomBytes(3).toString('hex')}`;
    const secretHash = crypto
      .createHash('sha256')
      .update(crypto.randomBytes(24).toString('hex'))
      .digest('hex');

    const [created] = await db
      .insert(tenants)
      .values({
        slug,
        name: parsed.data.name.trim(),
        nameAr: parsed.data.nameAr.trim() || parsed.data.name.trim(),
        currency: parsed.data.currency,
        plan: parsed.data.plan,
        isSampleData: false,
        webhookSecretHash: secretHash,
      })
      .returning();

    await db.insert(memberships).values({
      tenantId: created.id,
      userId: req.authUser!.id,
      invitedEmail: req.authUser!.email,
      memberName: req.authUser!.displayName,
      role: 'owner',
      status: 'active',
    });

    await recordAuditEvent({
      tenantId: created.id,
      actorType: 'user',
      actorId: req.authUser!.email,
      eventType: 'workspace_created',
      resourceType: 'tenant',
      resourceId: created.id,
      outcome: 'success',
      summary: `Created isolated workspace "${created.name}" (${created.currency})`,
    });

    return res.status(201).json({
      workspace: {
        tenantId: created.id,
        slug: created.slug,
        name: created.name,
        nameAr: created.nameAr,
        industry: created.industry,
        currency: created.currency,
        plan: created.plan,
        monthlyTokenLimit: created.monthlyTokenLimit,
        delayThresholdHours: created.delayThresholdHours,
        isSampleData: created.isSampleData,
        role: 'owner',
      },
    });
  } catch (error) {
    console.error('Failed to create workspace:', error);
    return res.status(500).json({ error: 'Failed to create workspace' });
  }
});

// ============================================================
// OVERVIEW / DASHBOARD METRICS (ALL TENANT-SCOPED)
// ============================================================

app.get('/api/dashboard', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenant!.id;
    const [
      allOrders,
      allProducts,
      allCustomers,
      allLeads,
      allApprovals,
      allUsage,
      recentAudit,
      allConvs,
    ] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(eq(orders.tenantId, tenantId))
        .orderBy(desc(orders.orderedAt)),
      db.select().from(products).where(eq(products.tenantId, tenantId)),
      db.select().from(customers).where(eq(customers.tenantId, tenantId)),
      db
        .select()
        .from(leads)
        .where(eq(leads.tenantId, tenantId))
        .orderBy(desc(leads.createdAt)),
      db
        .select()
        .from(approvalRequests)
        .where(eq(approvalRequests.tenantId, tenantId))
        .orderBy(desc(approvalRequests.createdAt)),
      db.select().from(usageRecords).where(eq(usageRecords.tenantId, tenantId)),
      db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.tenantId, tenantId))
        .orderBy(desc(auditEvents.createdAt))
        .limit(8),
      db.select().from(conversations).where(eq(conversations.tenantId, tenantId)),
    ]);

    const activeOrders = allOrders.filter(
      (o) => !['cancelled', 'refunded'].includes(o.status)
    );
    const totalSales = activeOrders.reduce((acc, o) => acc + o.totalAmount, 0);
    const delayedOrders = allOrders.filter((o) => o.status === 'delayed');
    const pendingApprovals = allApprovals.filter((a) => a.status === 'pending');
    const lowStockProducts = allProducts.filter((p) => p.stockQty <= p.reorderPoint);
    const escalatedConvs = allConvs.filter((c) => c.status === 'escalated');

    // Build 7-day sales & order trend strictly from DB orders
    const dayMap = new Map<string, { label: string; sales: number; orders: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
      dayMap.set(key, { label, sales: 0, orders: 0 });
    }
    for (const o of activeOrders) {
      const key = new Date(o.orderedAt).toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.sales += o.totalAmount;
        bucket.orders += 1;
      }
    }

    // Aggregate top products by sales revenue
    const prodSales = new Map<
      string,
      { name: string; sku: string; revenue: number; units: number; imageUrl: string; stockQty: number }
    >();
    const prodById = new Map(allProducts.map((p) => [p.id, p]));
    for (const o of activeOrders) {
      const p = o.productId ? prodById.get(o.productId) : undefined;
      const key = p ? p.sku : o.productName;
      const existing = prodSales.get(key) || {
        name: p ? p.name : o.productName,
        sku: p ? p.sku : 'SKU',
        revenue: 0,
        units: 0,
        imageUrl: p ? p.imageUrl : '',
        stockQty: p ? p.stockQty : 0,
      };
      existing.revenue += o.totalAmount;
      existing.units += o.quantity;
      prodSales.set(key, existing);
    }
    const topProducts = Array.from(prodSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 4);

    const totalTokens = allUsage.reduce((s, u) => s + u.inputTokens + u.outputTokens, 0);
    const totalEstimatedCostUsd = allUsage.reduce(
      (s, u) => s + Number.parseFloat(u.estimatedCostUsd || '0'),
      0
    );

    const leadStages = {
      new: allLeads.filter((l) => l.stage === 'new').length,
      qualified: allLeads.filter((l) => l.stage === 'qualified').length,
      offer: allLeads.filter((l) => l.stage === 'offer').length,
      won: allLeads.filter((l) => l.stage === 'won').length,
      lost: allLeads.filter((l) => l.stage === 'lost').length,
    };

    return res.json({
      tenant: req.tenant,
      role: req.membership!.role,
      kpis: {
        totalSales,
        totalOrders: allOrders.length,
        totalCustomers: allCustomers.length,
        openLeads: allLeads.filter((l) => !['won', 'lost'].includes(l.stage)).length,
        delayedOrdersCount: delayedOrders.length,
        pendingApprovalsCount: pendingApprovals.length,
        lowStockCount: lowStockProducts.length,
        escalatedConversationsCount: escalatedConvs.length,
      },
      salesSeries: Array.from(dayMap.values()),
      topProducts,
      recentOrders: allOrders.slice(0, 6),
      delayedOrders: delayedOrders.slice(0, 5),
      pendingApprovals: pendingApprovals.slice(0, 5),
      leadStages,
      recentAudit,
      usage: {
        totalTokens,
        monthlyTokenLimit: req.tenant!.monthlyTokenLimit,
        totalEstimatedCostUsd: totalEstimatedCostUsd.toFixed(4),
        runsCount: allUsage.length,
      },
    });
  } catch (error) {
    console.error('Failed to load dashboard:', error);
    return res.status(500).json({ error: 'Failed to load workspace dashboard' });
  }
});

app.post(
  '/api/dashboard/insight',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  rateLimit(20, 60_000),
  async (req: AuthRequest, res) => {
    try {
      const tenantId = req.tenant!.id;
      const language = req.body?.language === 'ar' ? 'ar' : 'en';
      const [allOrders, allProducts, allLeads, pendingApprovals] = await Promise.all([
        db.select().from(orders).where(eq(orders.tenantId, tenantId)),
        db.select().from(products).where(eq(products.tenantId, tenantId)),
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
        .reduce((s, o) => s + o.totalAmount, 0);

      const snapshot = {
        activeRevenue,
        currency: req.tenant!.currency,
        totalOrders: allOrders.length,
        delayedOrders: allOrders
          .filter((o) => o.status === 'delayed')
          .map((o) => ({ orderNumber: o.orderNumber, reason: o.exceptionReason })),
        lowStockItems: allProducts
          .filter((p) => p.stockQty <= p.reorderPoint)
          .map((p) => ({ sku: p.sku, name: p.name, stockQty: p.stockQty })),
        openLeadsCount: allLeads.filter((l) => !['won', 'lost'].includes(l.stage)).length,
        pendingApprovalsCount: pendingApprovals.length,
      };

      if (!env.hasGeminiKey) {
        return res.json({
          insight:
            language === 'ar'
              ? `ملخص فعلي من قاعدة البيانات: ${allOrders.length} طلبات بقيمة ${activeRevenue.toLocaleString()} ${req.tenant!.currency}، و${snapshot.delayedOrders.length} طلبات متأخرة، و${pendingApprovals.length} موافقات معلقة.`
              : `Live DB summary: ${allOrders.length} orders totaling ${activeRevenue.toLocaleString()} ${req.tenant!.currency}, ${snapshot.delayedOrders.length} delayed orders, and ${pendingApprovals.length} pending approvals.`,
          recommendation:
            language === 'ar'
              ? 'أضف GEMINI_API_KEY على الخادم لتفعيل التحليل التنفيذي التوليدي، وراجع الموافقات والطلبات المتأخرة.'
              : 'Configure GEMINI_API_KEY on the server to enable generative briefing, and review pending approvals/delayed orders.',
          riskLevel: snapshot.delayedOrders.length > 0 || pendingApprovals.length > 0 ? 'medium' : 'low',
          factBasis: [
            `Orders: ${allOrders.length}`,
            `Delayed: ${snapshot.delayedOrders.length}`,
            `Pending approvals: ${pendingApprovals.length}`,
          ],
          correlationId: createCorrelationId('ins'),
          model: 'deterministic_fallback',
          templateVersion: '1.1.0',
        });
      }

      const result = await generateExecutiveInsight({
        tenantId,
        tenantName: req.tenant!.name,
        currency: req.tenant!.currency,
        language,
        metricsSnapshot: snapshot,
      });

      return res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate business insight';
      console.error('AI insight generation error:', error);
      return res.status(502).json({ error: message });
    }
  }
);

// ============================================================
// PRODUCTS, INVENTORY & CSV IMPORT WITH VALIDATION
// ============================================================

app.get('/api/products', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.tenantId, req.tenant!.id))
      .orderBy(desc(products.createdAt));
    return res.json({ products: rows });
  } catch (error) {
    console.error('Error fetching products:', error);
    return res.status(500).json({ error: 'Failed to load products' });
  }
});

const productCreateSchema = z.object({
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(140),
  nameAr: z.string().max(140).optional().default(''),
  category: z.string().min(2).max(60).optional().default('Electronics'),
  price: z.number().int().positive(),
  stockQty: z.number().int().min(0),
  reorderPoint: z.number().int().min(0).optional().default(5),
  specs: z.string().max(500).optional().default(''),
});

app.post(
  '/api/products',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    const parsed = productCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: 'Invalid product data', details: parsed.error.flatten() });
    }
    try {
      const [created] = await db
        .insert(products)
        .values({
          tenantId: req.tenant!.id,
          sku: parsed.data.sku.trim().toUpperCase(),
          name: parsed.data.name.trim(),
          nameAr: parsed.data.nameAr.trim() || parsed.data.name.trim(),
          category: parsed.data.category.trim(),
          price: parsed.data.price,
          stockQty: parsed.data.stockQty,
          reorderPoint: parsed.data.reorderPoint,
          specs: parsed.data.specs.trim(),
          sourceName: 'manual_entry',
          lastSyncedAt: new Date(),
        })
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'product_created',
        resourceType: 'product',
        resourceId: created.id,
        outcome: 'success',
        summary: `Added product ${created.sku} (${created.name}) at ${created.price} ${req.tenant!.currency}`,
      });

      return res.status(201).json({ product: created });
    } catch (error) {
      console.error('Failed to add product:', error);
      return res.status(409).json({ error: 'SKU already exists in this workspace or insert failed' });
    }
  }
);

function parseProductCsv(csvText: string) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = lines[0].toLowerCase().startsWith('sku,') ? 1 : 0;
  return lines.slice(startIdx).map((line, idx) => {
    const parts = line.split(',').map((p) => p.trim());
    return {
      rowNumber: idx + startIdx + 1,
      sku: (parts[0] || '').toUpperCase(),
      name: parts[1] || '',
      category: parts[2] || 'Electronics',
      price: Number(parts[3]),
      stockQty: Number(parts[4]),
      specs: parts[5] || '',
    };
  });
}

app.post(
  '/api/products/import-preview',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
    if (!csvText.trim()) {
      return res.status(400).json({ error: 'CSV content is empty' });
    }
    try {
      const existing = await db
        .select({ sku: products.sku })
        .from(products)
        .where(eq(products.tenantId, req.tenant!.id));
      const existingSet = new Set(existing.map((e) => e.sku.toUpperCase()));
      const seenInBatch = new Set<string>();

      const rows = parseProductCsv(csvText).map((r) => {
        const errors: string[] = [];
        if (!r.sku || r.sku.length < 2) errors.push('Missing or short SKU');
        if (!r.name || r.name.length < 2) errors.push('Missing product name');
        if (!Number.isInteger(r.price) || r.price <= 0) errors.push('Price must be a positive integer');
        if (!Number.isInteger(r.stockQty) || r.stockQty < 0) errors.push('Stock must be >= 0');
        if (seenInBatch.has(r.sku)) errors.push('Duplicate SKU in CSV batch');
        seenInBatch.add(r.sku);
        const isUpdate = existingSet.has(r.sku);
        return { ...r, isUpdate, valid: errors.length === 0, errors };
      });

      return res.json({
        totalRows: rows.length,
        validCount: rows.filter((r) => r.valid).length,
        errorCount: rows.filter((r) => !r.valid).length,
        rows,
      });
    } catch (error) {
      console.error('Import preview error:', error);
      return res.status(500).json({ error: 'Failed to validate CSV data' });
    }
  }
);

app.post(
  '/api/products/import-commit',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
    if (!csvText.trim()) {
      return res.status(400).json({ error: 'CSV content is empty' });
    }
    try {
      const rows = parseProductCsv(csvText);
      const validRows = rows.filter(
        (r) =>
          r.sku.length >= 2 &&
          r.name.length >= 2 &&
          Number.isInteger(r.price) &&
          r.price > 0 &&
          Number.isInteger(r.stockQty) &&
          r.stockQty >= 0
      );

      let imported = 0;
      const now = new Date();
      for (const r of validRows) {
        await db
          .insert(products)
          .values({
            tenantId: req.tenant!.id,
            sku: r.sku,
            name: r.name,
            nameAr: r.name,
            category: r.category || 'Electronics',
            price: r.price,
            stockQty: r.stockQty,
            specs: r.specs,
            sourceName: 'csv_import',
            lastSyncedAt: now,
          })
          .onConflictDoUpdate({
            target: [products.tenantId, products.sku],
            set: {
              name: r.name,
              category: r.category || 'Electronics',
              price: r.price,
              stockQty: r.stockQty,
              specs: r.specs,
              sourceName: 'csv_import',
              lastSyncedAt: now,
            },
          });
        imported += 1;
      }

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'data_import_completed',
        resourceType: 'products',
        resourceId: `batch_${imported}`,
        outcome: 'success',
        summary: `Imported/synced ${imported} validated product rows from CSV`,
        metadata: { totalParsed: rows.length, imported },
      });

      return res.json({ imported });
    } catch (error) {
      console.error('CSV import commit error:', error);
      return res.status(500).json({ error: 'Failed to commit CSV import' });
    }
  }
);

app.post(
  '/api/products/:id/request-price-change',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const productId = Number.parseInt(String(req.params.id), 10);
    const proposedPrice = Number(req.body?.proposedPrice);
    const reason = String(req.body?.reason || '').trim();

    if (Number.isNaN(productId) || !Number.isInteger(proposedPrice) || proposedPrice <= 0 || reason.length < 3) {
      return res.status(400).json({ error: 'Provide a valid positive price and reason' });
    }

    try {
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, productId), eq(products.tenantId, req.tenant!.id)))
        .limit(1);

      if (!prod) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const payload = {
        productId: prod.id,
        sku: prod.sku,
        previousPrice: prod.price,
        proposedPrice,
        currency: req.tenant!.currency,
      };

      const [apr] = await db
        .insert(approvalRequests)
        .values({
          tenantId: req.tenant!.id,
          actionType: 'price_change',
          resourceType: 'product',
          resourceId: prod.id,
          resourceLabel: `Price Update — ${prod.name}`,
          requestedByAgent: req.authUser!.email,
          reason,
          evidenceJson: JSON.stringify([
            `Current SKU ${prod.sku} price: ${prod.price.toLocaleString()} ${req.tenant!.currency}`,
            `Proposed price: ${proposedPrice.toLocaleString()} ${req.tenant!.currency}`,
          ]),
          payloadJson: JSON.stringify(payload),
          payloadHash: hashPayload(payload),
          idempotencyKey: `apr_price_${prod.id}_${Date.now()}`,
          impactSummary: `Update ${prod.sku} from ${prod.price.toLocaleString()} to ${proposedPrice.toLocaleString()} ${req.tenant!.currency}`,
          status: 'pending',
          expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
        })
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'approval_requested',
        resourceType: 'product',
        resourceId: prod.id,
        outcome: 'success',
        summary: `Queued approval #${apr.id} for price update on ${prod.sku}`,
      });

      return res.status(201).json({ approval: apr });
    } catch (error) {
      console.error('Failed to queue price change approval:', error);
      return res.status(500).json({ error: 'Failed to create approval request' });
    }
  }
);

// ============================================================
// ORDERS & OPERATIONS
// ============================================================

app.get('/api/orders', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.tenantId, req.tenant!.id))
      .orderBy(desc(orders.orderedAt));
    return res.json({ orders: rows });
  } catch (error) {
    console.error('Error fetching orders:', error);
    return res.status(500).json({ error: 'Failed to load orders' });
  }
});

const orderCreateSchema = z.object({
  customerName: z.string().min(2).max(120),
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(100),
});

app.post(
  '/api/orders',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'sales', 'operations']),
  async (req: AuthRequest, res) => {
    const parsed = orderCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid order payload' });
    }
    try {
      const [prod] = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.id, parsed.data.productId),
            eq(products.tenantId, req.tenant!.id)
          )
        )
        .limit(1);
      if (!prod) {
        return res.status(404).json({ error: 'Selected product not found in this workspace' });
      }
      if (prod.stockQty < parsed.data.quantity) {
        return res.status(400).json({
          error: `Insufficient stock for ${prod.name}. Available: ${prod.stockQty}`,
        });
      }

      const orderNumber = String(1050 + Math.floor(Math.random() * 8900));
      const totalAmount = prod.price * parsed.data.quantity;

      const [created] = await db
        .insert(orders)
        .values({
          tenantId: req.tenant!.id,
          orderNumber,
          customerName: parsed.data.customerName.trim(),
          productId: prod.id,
          productName: prod.name,
          quantity: parsed.data.quantity,
          totalAmount,
          status: 'pending',
          exceptionReason: '',
        })
        .returning();

      await db
        .update(products)
        .set({ stockQty: prod.stockQty - parsed.data.quantity, lastSyncedAt: new Date() })
        .where(and(eq(products.id, prod.id), eq(products.tenantId, req.tenant!.id)));

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'order_created',
        resourceType: 'order',
        resourceId: created.orderNumber,
        outcome: 'success',
        summary: `Created Order #${created.orderNumber} (${created.totalAmount} ${req.tenant!.currency}) and decremented stock`,
      });

      return res.status(201).json({ order: created });
    } catch (error) {
      console.error('Failed to create order:', error);
      return res.status(500).json({ error: 'Failed to create order' });
    }
  }
);

app.patch(
  '/api/orders/:id/status',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    const orderId = Number.parseInt(String(req.params.id), 10);
    const status = String(req.body?.status || '');
    const exceptionReason = String(req.body?.exceptionReason || '').trim();

    if (['cancelled', 'refunded'].includes(status)) {
      return res.status(403).json({
        error: 'Cancellations and refunds are approval-gated sensitive actions. Queue an approval request instead.',
      });
    }

    if (
      Number.isNaN(orderId) ||
      !['pending', 'processing', 'shipped', 'delivered', 'delayed'].includes(status)
    ) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    try {
      const [updated] = await db
        .update(orders)
        .set({
          status,
          exceptionReason: status === 'delayed' ? exceptionReason || 'Flagged by operations' : '',
          deliveredAt: status === 'delivered' ? new Date() : undefined,
          lastSyncedAt: new Date(),
        })
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, req.tenant!.id)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Order not found' });
      }

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: status === 'delayed' ? 'order_exception_detected' : 'order_status_updated',
        resourceType: 'order',
        resourceId: updated.orderNumber,
        outcome: 'success',
        summary: `Updated Order #${updated.orderNumber} status to ${status}`,
      });

      return res.json({ order: updated });
    } catch (error) {
      console.error('Failed to update order status:', error);
      return res.status(500).json({ error: 'Failed to update order status' });
    }
  }
);

app.post(
  '/api/orders/:id/request-sensitive-action',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const orderId = Number.parseInt(String(req.params.id), 10);
    const actionType = String(req.body?.actionType || '');
    const reason = String(req.body?.reason || '').trim();

    if (
      Number.isNaN(orderId) ||
      !['refund_order', 'cancel_order'].includes(actionType) ||
      reason.length < 3
    ) {
      return res.status(400).json({ error: 'Provide valid actionType and reason' });
    }

    try {
      const [ord] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, req.tenant!.id)))
        .limit(1);
      if (!ord) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const payload = {
        orderId: ord.id,
        orderNumber: ord.orderNumber,
        refundAmount: ord.totalAmount,
        currency: req.tenant!.currency,
        newStatus: actionType === 'refund_order' ? 'refunded' : 'cancelled',
      };

      const [apr] = await db
        .insert(approvalRequests)
        .values({
          tenantId: req.tenant!.id,
          actionType,
          resourceType: 'order',
          resourceId: ord.id,
          resourceLabel:
            actionType === 'refund_order'
              ? `Refund Request #${ord.orderNumber} — ${ord.productName}`
              : `Cancel Request #${ord.orderNumber} — ${ord.productName}`,
          requestedByAgent: req.authUser!.email,
          reason,
          evidenceJson: JSON.stringify([
            `Order #${ord.orderNumber} (${ord.status}) · ${ord.totalAmount.toLocaleString()} ${req.tenant!.currency}`,
            `Requested by ${req.authUser!.email}`,
          ]),
          payloadJson: JSON.stringify(payload),
          payloadHash: hashPayload(payload),
          idempotencyKey: `apr_${actionType}_${ord.id}_${Date.now()}`,
          impactSummary:
            actionType === 'refund_order'
              ? `Refund ${ord.totalAmount.toLocaleString()} ${req.tenant!.currency} & mark #${ord.orderNumber} refunded`
              : `Cancel Order #${ord.orderNumber} (${ord.totalAmount.toLocaleString()} ${req.tenant!.currency})`,
          status: 'pending',
          expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
        })
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'approval_requested',
        resourceType: 'order',
        resourceId: ord.orderNumber,
        outcome: 'success',
        summary: `Queued human approval #${apr.id} (${actionType}) for Order #${ord.orderNumber}`,
      });

      return res.status(201).json({ approval: apr });
    } catch (error) {
      console.error('Failed to request sensitive order action:', error);
      return res.status(500).json({ error: 'Failed to create approval request' });
    }
  }
);

// ============================================================
// CRM & LEADS PIPELINE
// ============================================================

app.get('/api/leads', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(leads)
      .where(eq(leads.tenantId, req.tenant!.id))
      .orderBy(desc(leads.updatedAt));
    return res.json({ leads: rows });
  } catch (error) {
    console.error('Error fetching leads:', error);
    return res.status(500).json({ error: 'Failed to load leads' });
  }
});

const leadCreateSchema = z.object({
  customerName: z.string().min(2).max(120),
  contact: z.string().max(120).optional().default(''),
  needSummary: z.string().min(3).max(400),
  productInterest: z.string().max(140).optional().default(''),
  budget: z.number().int().positive().nullable().optional(),
  stage: z.enum(['new', 'qualified', 'offer', 'won', 'lost']).optional().default('new'),
  nextAction: z.string().min(2).max(240),
  nextActionDue: z.string().max(40).optional().default(''),
});

app.post(
  '/api/leads',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'sales', 'support']),
  async (req: AuthRequest, res) => {
    const parsed = leadCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid lead payload' });
    }
    try {
      const [created] = await db
        .insert(leads)
        .values({
          tenantId: req.tenant!.id,
          customerName: parsed.data.customerName.trim(),
          contact: parsed.data.contact.trim(),
          needSummary: parsed.data.needSummary.trim(),
          productInterest: parsed.data.productInterest.trim(),
          budget: parsed.data.budget ?? null,
          stage: parsed.data.stage,
          source: 'manual',
          ownerName: req.authUser!.displayName,
          nextAction: parsed.data.nextAction.trim(),
          nextActionDue: parsed.data.nextActionDue.trim(),
        })
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'lead_created',
        resourceType: 'lead',
        resourceId: created.id,
        outcome: 'success',
        summary: `Created lead "${created.customerName}" in stage ${created.stage}`,
      });

      return res.status(201).json({ lead: created });
    } catch (error) {
      console.error('Failed to create lead:', error);
      return res.status(500).json({ error: 'Failed to create lead' });
    }
  }
);

app.patch(
  '/api/leads/:id',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'sales', 'support']),
  async (req: AuthRequest, res) => {
    const leadId = Number.parseInt(String(req.params.id), 10);
    if (Number.isNaN(leadId)) {
      return res.status(400).json({ error: 'Invalid lead ID' });
    }
    const updates: Partial<{ stage: string; nextAction: string; ownerName: string; updatedAt: Date }> = {
      updatedAt: new Date(),
    };
    if (['new', 'qualified', 'offer', 'won', 'lost'].includes(req.body?.stage)) {
      updates.stage = req.body.stage;
    }
    if (typeof req.body?.nextAction === 'string' && req.body.nextAction.trim()) {
      updates.nextAction = req.body.nextAction.trim().slice(0, 240);
    }
    if (typeof req.body?.ownerName === 'string' && req.body.ownerName.trim()) {
      updates.ownerName = req.body.ownerName.trim().slice(0, 100);
    }

    try {
      const [existing] = await db
        .select()
        .from(leads)
        .where(and(eq(leads.id, leadId), eq(leads.tenantId, req.tenant!.id)))
        .limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'Lead not found' });
      }

      const [updated] = await db
        .update(leads)
        .set(updates)
        .where(and(eq(leads.id, leadId), eq(leads.tenantId, req.tenant!.id)))
        .returning();

      if (updates.stage && updates.stage !== existing.stage) {
        await db.insert(leadStageHistory).values({
          tenantId: req.tenant!.id,
          leadId: updated.id,
          fromStage: existing.stage,
          toStage: updates.stage,
          changedBy: req.authUser!.email,
        });
      }

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'lead_stage_changed',
        resourceType: 'lead',
        resourceId: updated.id,
        outcome: 'success',
        summary: `Updated lead "${updated.customerName}" -> stage: ${updated.stage}`,
      });

      return res.json({ lead: updated });
    } catch (error) {
      console.error('Failed to update lead:', error);
      return res.status(500).json({ error: 'Failed to update lead' });
    }
  }
);

app.get('/api/leads/:id/history', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const leadId = Number.parseInt(String(req.params.id), 10);
  if (Number.isNaN(leadId)) {
    return res.status(400).json({ error: 'Invalid lead ID' });
  }
  try {
    const history = await db
      .select()
      .from(leadStageHistory)
      .where(
        and(
          eq(leadStageHistory.tenantId, req.tenant!.id),
          eq(leadStageHistory.leadId, leadId)
        )
      )
      .orderBy(desc(leadStageHistory.changedAt));
    return res.json({ history });
  } catch (error) {
    console.error('Error fetching lead history:', error);
    return res.status(500).json({ error: 'Failed to load lead stage history' });
  }
});

app.get(
  '/api/audit/export',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.tenantId, req.tenant!.id))
        .orderBy(desc(auditEvents.createdAt))
        .limit(200);
      const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
      const header = 'id,created_at,actor_type,actor_id,event_type,resource_type,resource_id,outcome,correlation_id,summary';
      const lines = rows.map((r) =>
        [
          r.id,
          r.createdAt.toISOString(),
          escapeCsv(r.actorType),
          escapeCsv(r.actorId),
          escapeCsv(r.eventType),
          escapeCsv(r.resourceType),
          escapeCsv(r.resourceId),
          escapeCsv(r.outcome),
          escapeCsv(r.correlationId),
          escapeCsv(r.summary),
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="bizmate-audit-${req.tenant!.slug}.csv"`);
      return res.send([header, ...lines].join('\n'));
    } catch (error) {
      console.error('Audit export error:', error);
      return res.status(500).json({ error: 'Failed to export audit log' });
    }
  }
);

app.get('/api/automation/jobs', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const jobs = await db
      .select()
      .from(automationJobs)
      .where(eq(automationJobs.tenantId, req.tenant!.id))
      .orderBy(desc(automationJobs.createdAt))
      .limit(30);
    return res.json({ jobs });
  } catch (error) {
    console.error('Error loading automation jobs:', error);
    return res.status(500).json({ error: 'Failed to load automation jobs' });
  }
});

app.post(
  '/api/automation/run',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    try {
      const delayScan = await scanAndFlagDelayedOrders(req.tenant!.id);
      const queued = await db
        .select()
        .from(automationJobs)
        .where(
          and(
            eq(automationJobs.tenantId, req.tenant!.id),
            eq(automationJobs.status, 'queued')
          )
        )
        .limit(10);

      let processedJobs = 0;
      for (const job of queued) {
        await db
          .update(automationJobs)
          .set({
            status: 'completed',
            attempts: job.attempts + 1,
            completedAt: new Date(),
          })
          .where(and(eq(automationJobs.id, job.id), eq(automationJobs.tenantId, req.tenant!.id)));
        processedJobs += 1;
      }

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'automation_worker_ran',
        resourceType: 'automation',
        resourceId: String(req.tenant!.id),
        outcome: 'success',
        summary: `Automation run: flagged ${delayScan.flagged} delayed orders, processed ${processedJobs} queued jobs`,
      });

      return res.json({
        delayedFlagged: delayScan.flagged,
        processedJobs,
      });
    } catch (error) {
      console.error('Automation run error:', error);
      return res.status(500).json({ error: 'Failed to execute automation run' });
    }
  }
);

app.get('/api/customers', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(customers)
      .where(eq(customers.tenantId, req.tenant!.id))
      .orderBy(desc(customers.createdAt));
    return res.json({ customers: rows });
  } catch (error) {
    console.error('Error fetching customers:', error);
    return res.status(500).json({ error: 'Failed to load customers' });
  }
});

app.post(
  '/api/orders/scan-delays',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin', 'operations']),
  async (req: AuthRequest, res) => {
    try {
      const result = await scanAndFlagDelayedOrders(req.tenant!.id);
      return res.json(result);
    } catch (error) {
      console.error('Error scanning delayed orders:', error);
      return res.status(500).json({ error: 'Failed to scan delayed orders' });
    }
  }
);

// ============================================================
// KNOWLEDGE BASE (VERSIONED STORE POLICIES)
// ============================================================

app.get('/api/knowledge', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(knowledgeSources)
      .where(eq(knowledgeSources.tenantId, req.tenant!.id))
      .orderBy(desc(knowledgeSources.updatedAt));
    return res.json({ sources: rows });
  } catch (error) {
    console.error('Error fetching knowledge sources:', error);
    return res.status(500).json({ error: 'Failed to load knowledge sources' });
  }
});

const knowledgeSchema = z.object({
  title: z.string().min(3).max(140),
  titleAr: z.string().max(140).optional().default(''),
  category: z.enum(['returns', 'delivery', 'warranty', 'faq', 'pricing_policy']),
  content: z.string().min(10).max(3000),
  contentAr: z.string().max(3000).optional().default(''),
  status: z.enum(['published', 'draft', 'archived']).optional().default('draft'),
  effectiveDate: z.string().max(20).optional().default('2026-12-05'),
});

app.post(
  '/api/knowledge',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const parsed = knowledgeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid knowledge source payload' });
    }
    try {
      const [created] = await db
        .insert(knowledgeSources)
        .values({
          tenantId: req.tenant!.id,
          title: parsed.data.title.trim(),
          titleAr: parsed.data.titleAr.trim() || parsed.data.title.trim(),
          category: parsed.data.category,
          content: parsed.data.content.trim(),
          contentAr: parsed.data.contentAr.trim(),
          version: 1,
          status: parsed.data.status,
          effectiveDate: parsed.data.effectiveDate,
          updatedBy: req.authUser!.email,
        })
        .returning();

      await syncKnowledgeChunksForSource(req.tenant!.id, created.id);

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'knowledge_source_created',
        resourceType: 'knowledge_source',
        resourceId: created.id,
        outcome: 'success',
        summary: `Added knowledge source "${created.title}" (${created.status})`,
      });

      return res.status(201).json({ source: created });
    } catch (error) {
      console.error('Failed to add knowledge source:', error);
      return res.status(500).json({ error: 'Failed to create knowledge source' });
    }
  }
);

app.patch(
  '/api/knowledge/:id',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const sourceId = Number.parseInt(String(req.params.id), 10);
    if (Number.isNaN(sourceId)) {
      return res.status(400).json({ error: 'Invalid source ID' });
    }
    try {
      const [existing] = await db
        .select()
        .from(knowledgeSources)
        .where(
          and(eq(knowledgeSources.id, sourceId), eq(knowledgeSources.tenantId, req.tenant!.id))
        )
        .limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'Knowledge source not found' });
      }

      const nextStatus = ['published', 'draft', 'archived'].includes(req.body?.status)
        ? req.body.status
        : existing.status;

      const [updated] = await db
        .update(knowledgeSources)
        .set({
          status: nextStatus,
          content:
            typeof req.body?.content === 'string' && req.body.content.trim()
              ? req.body.content.trim()
              : existing.content,
          contentAr:
            typeof req.body?.contentAr === 'string'
              ? req.body.contentAr.trim()
              : existing.contentAr,
          version: existing.version + 1,
          updatedBy: req.authUser!.email,
          updatedAt: new Date(),
        })
        .where(
          and(eq(knowledgeSources.id, sourceId), eq(knowledgeSources.tenantId, req.tenant!.id))
        )
        .returning();

      await syncKnowledgeChunksForSource(req.tenant!.id, updated.id);

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType:
          nextStatus === 'published'
            ? 'knowledge_source_published'
            : 'knowledge_source_updated',
        resourceType: 'knowledge_source',
        resourceId: updated.id,
        outcome: 'success',
        summary: `Updated "${updated.title}" to v${updated.version} (${updated.status})`,
      });

      return res.json({ source: updated });
    } catch (error) {
      console.error('Failed to update knowledge source:', error);
      return res.status(500).json({ error: 'Failed to update knowledge source' });
    }
  }
);

// ============================================================
// AI WORKSPACE: CONVERSATIONS, MULTI-AGENT ROUTER, SUPERVISED DRAFTS & HANDOFF
// ============================================================

app.get('/api/conversations', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.tenantId, req.tenant!.id))
      .orderBy(desc(conversations.lastMessageAt));
    return res.json({ conversations: rows });
  } catch (error) {
    console.error('Error loading conversations:', error);
    return res.status(500).json({ error: 'Failed to load conversations' });
  }
});

app.post('/api/conversations', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const customerName = String(req.body?.customerName || 'Walk-in Customer').trim().slice(0, 100);
  const channel = ['web_chat', 'whatsapp_sim', 'internal_copilot'].includes(req.body?.channel)
    ? req.body.channel
    : 'web_chat';
  const assignedAgent = ['support', 'sales', 'operations', 'analyst', 'executive'].includes(
    req.body?.assignedAgent
  )
    ? req.body.assignedAgent
    : 'support';

  try {
    const [created] = await db
      .insert(conversations)
      .values({
        tenantId: req.tenant!.id,
        customerName,
        channel,
        status: 'open',
        assignedAgent,
        automationPaused: false,
      })
      .returning();
    return res.status(201).json({ conversation: created });
  } catch (error) {
    console.error('Error creating conversation:', error);
    return res.status(500).json({ error: 'Failed to create conversation' });
  }
});

app.get(
  '/api/conversations/:id/messages',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const convId = Number.parseInt(String(req.params.id), 10);
    if (Number.isNaN(convId)) {
      return res.status(400).json({ error: 'Invalid conversation ID' });
    }
    try {
      const [conv] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, convId), eq(conversations.tenantId, req.tenant!.id)))
        .limit(1);
      if (!conv) {
        return res.status(404).json({ error: 'Conversation not found' });
      }
      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, convId),
            eq(messages.tenantId, req.tenant!.id)
          )
        )
        .orderBy(messages.createdAt);
      return res.json({ conversation: conv, messages: rows });
    } catch (error) {
      console.error('Error fetching messages:', error);
      return res.status(500).json({ error: 'Failed to load messages' });
    }
  }
);

app.post(
  '/api/conversations/:id/message',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const convId = Number.parseInt(String(req.params.id), 10);
    const body = String(req.body?.body || '').trim();
    const senderMode = req.body?.senderMode === 'operator' ? 'operator' : 'customer';
    const supervisedMode = Boolean(req.body?.supervisedMode);
    const agentRole = ['support', 'sales', 'operations', 'analyst', 'executive'].includes(
      req.body?.agentRole
    )
      ? req.body.agentRole
      : 'support';

    if (Number.isNaN(convId) || !body) {
      return res.status(400).json({ error: 'Message text is required' });
    }

    try {
      const [conv] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, convId), eq(conversations.tenantId, req.tenant!.id)))
        .limit(1);
      if (!conv) {
        return res.status(404).json({ error: 'Conversation not found' });
      }

      const [userMsg] = await db
        .insert(messages)
        .values({
          tenantId: req.tenant!.id,
          conversationId: conv.id,
          senderType: senderMode === 'operator' ? 'operator' : 'customer',
          senderName: senderMode === 'operator' ? req.authUser!.displayName : conv.customerName,
          body,
          factLabel: senderMode === 'operator' ? 'operator_reply' : 'verified_data',
          citationsJson: '[]',
          isApprovedToSend: true,
        })
        .returning();

      await db
        .update(conversations)
        .set({ lastMessageAt: new Date() })
        .where(and(eq(conversations.id, conv.id), eq(conversations.tenantId, req.tenant!.id)));

      // If operator sent directly OR automation is paused due to human handoff, do not run autonomous AI reply
      if (senderMode === 'operator' || conv.automationPaused) {
        return res.json({
          userMessage: userMsg,
          aiMessage: null,
          automationPaused: conv.automationPaused,
        });
      }

      const aiResult = await runGroundedAgentTurn({
        tenantId: req.tenant!.id,
        tenantName: req.tenant!.name,
        currency: req.tenant!.currency,
        conversationId: conv.id,
        agentRole,
        userMessage: body,
        actorEmail: req.authUser!.email,
      });

      const [aiMsg] = await db
        .insert(messages)
        .values({
          tenantId: req.tenant!.id,
          conversationId: conv.id,
          senderType: supervisedMode ? 'ai_draft' : 'ai_sent',
          senderName: `${agentRole.charAt(0).toUpperCase() + agentRole.slice(1)} Agent`,
          body: aiResult.replyText,
          factLabel: aiResult.factLabel,
          citationsJson: JSON.stringify(aiResult.citations),
          isApprovedToSend: !supervisedMode,
        })
        .returning();

      if (!aiResult.escalated) {
        await db
          .update(conversations)
          .set({
            assignedAgent: agentRole,
            status: supervisedMode ? 'ai_draft' : 'open',
            lastMessageAt: new Date(),
          })
          .where(and(eq(conversations.id, conv.id), eq(conversations.tenantId, req.tenant!.id)));
      }

      return res.json({
        userMessage: userMsg,
        aiMessage: aiMsg,
        meta: {
          escalated: aiResult.escalated,
          approvalCreatedId: aiResult.approvalCreatedId,
          leadCreatedId: aiResult.leadCreatedId,
          correlationId: aiResult.correlationId,
          tokensUsed: aiResult.inputTokens + aiResult.outputTokens,
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI agent request failed';
      console.error('Conversation message error:', error);
      return res.status(502).json({ error: msg });
    }
  }
);

app.post(
  '/api/conversations/:id/draft/:messageId/send',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const convId = Number.parseInt(String(req.params.id), 10);
    const messageId = Number.parseInt(String(req.params.messageId), 10);
    const editedBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';

    if (Number.isNaN(convId) || Number.isNaN(messageId)) {
      return res.status(400).json({ error: 'Invalid IDs' });
    }
    try {
      const [updated] = await db
        .update(messages)
        .set({
          senderType: 'ai_sent',
          isApprovedToSend: true,
          ...(editedBody ? { body: editedBody } : {}),
        })
        .where(
          and(
            eq(messages.id, messageId),
            eq(messages.conversationId, convId),
            eq(messages.tenantId, req.tenant!.id)
          )
        )
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Draft message not found' });
      }

      await db
        .update(conversations)
        .set({ status: 'open', lastMessageAt: new Date() })
        .where(and(eq(conversations.id, convId), eq(conversations.tenantId, req.tenant!.id)));

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'answer_sent',
        resourceType: 'message',
        resourceId: updated.id,
        outcome: 'success',
        summary: `Operator approved & sent AI draft in conversation #${convId}`,
      });

      return res.json({ message: updated });
    } catch (error) {
      console.error('Failed to approve draft:', error);
      return res.status(500).json({ error: 'Failed to send draft' });
    }
  }
);

app.post(
  '/api/conversations/:id/escalate',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const convId = Number.parseInt(String(req.params.id), 10);
    const reason = String(req.body?.reason || 'Manual human handoff by operator').trim();
    if (Number.isNaN(convId)) return res.status(400).json({ error: 'Invalid conversation ID' });
    try {
      const [updated] = await db
        .update(conversations)
        .set({
          status: 'escalated',
          assignedAgent: 'human',
          escalationReason: reason,
          automationPaused: true,
          lastMessageAt: new Date(),
        })
        .where(and(eq(conversations.id, convId), eq(conversations.tenantId, req.tenant!.id)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Conversation not found' });

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'answer_escalated',
        resourceType: 'conversation',
        resourceId: convId,
        outcome: 'escalated',
        summary: `Human handoff activated for conversation #${convId}: ${reason}`,
      });
      return res.json({ conversation: updated });
    } catch (error) {
      console.error('Failed to escalate:', error);
      return res.status(500).json({ error: 'Failed to escalate conversation' });
    }
  }
);

app.post(
  '/api/conversations/:id/resume',
  requireAuth,
  requireTenantContext,
  async (req: AuthRequest, res) => {
    const convId = Number.parseInt(String(req.params.id), 10);
    if (Number.isNaN(convId)) return res.status(400).json({ error: 'Invalid conversation ID' });
    try {
      const [updated] = await db
        .update(conversations)
        .set({
          status: 'open',
          assignedAgent: 'support',
          automationPaused: false,
          escalationReason: '',
        })
        .where(and(eq(conversations.id, convId), eq(conversations.tenantId, req.tenant!.id)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Conversation not found' });
      return res.json({ conversation: updated });
    } catch (error) {
      console.error('Failed to resume automation:', error);
      return res.status(500).json({ error: 'Failed to resume automation' });
    }
  }
);

// ============================================================
// APPROVAL GATE (PAYLOAD HASH BINDING & REVALIDATION) + AUDIT LOG
// ============================================================

app.get('/api/approvals', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.tenantId, req.tenant!.id))
      .orderBy(desc(approvalRequests.createdAt));
    return res.json({ approvals: rows });
  } catch (error) {
    console.error('Error fetching approvals:', error);
    return res.status(500).json({ error: 'Failed to load approvals' });
  }
});

app.post(
  '/api/approvals/:id/decide',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const approvalId = Number.parseInt(String(req.params.id), 10);
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    const note = String(req.body?.note || '').trim().slice(0, 300);

    if (Number.isNaN(approvalId) || !decision) {
      return res.status(400).json({ error: 'Valid decision ("approve" or "reject") is required' });
    }

    const correlationId = createCorrelationId('dec');
    try {
      // Atomically claim pending approval to prevent concurrent double-execution
      const [claimed] = await db
        .update(approvalRequests)
        .set({ status: 'executing' })
        .where(
          and(
            eq(approvalRequests.id, approvalId),
            eq(approvalRequests.tenantId, req.tenant!.id),
            eq(approvalRequests.status, 'pending')
          )
        )
        .returning();

      if (!claimed) {
        const [existing] = await db
          .select()
          .from(approvalRequests)
          .where(
            and(
              eq(approvalRequests.id, approvalId),
              eq(approvalRequests.tenantId, req.tenant!.id)
            )
          )
          .limit(1);
        if (!existing) {
          return res.status(404).json({ error: 'Approval request not found' });
        }
        return res.status(409).json({
          error: `Approval request is already "${existing.status}" and cannot be executed twice (idempotency guard).`,
        });
      }
      const apr = claimed;

      // Check expiry
      if (new Date(apr.expiresAt).getTime() < Date.now()) {
        await db
          .update(approvalRequests)
          .set({ status: 'expired', decidedAt: new Date() })
          .where(eq(approvalRequests.id, apr.id));
        await recordAuditEvent({
          tenantId: req.tenant!.id,
          actorType: 'user',
          actorId: req.authUser!.email,
          eventType: 'approval_expired',
          resourceType: 'approval_request',
          resourceId: apr.id,
          outcome: 'denied',
          correlationId,
          summary: `Blocked execution of expired approval #${apr.id}`,
        });
        return res.status(410).json({ error: 'Approval request has expired' });
      }

      if (decision === 'reject') {
        const [rejected] = await db
          .update(approvalRequests)
          .set({
            status: 'rejected',
            decidedByEmail: req.authUser!.email,
            decisionNote: note || 'Rejected by reviewer',
            decidedAt: new Date(),
          })
          .where(eq(approvalRequests.id, apr.id))
          .returning();

        await recordAuditEvent({
          tenantId: req.tenant!.id,
          actorType: 'user',
          actorId: req.authUser!.email,
          eventType: 'approval_rejected',
          resourceType: 'approval_request',
          resourceId: apr.id,
          outcome: 'success',
          correlationId,
          summary: `Rejected approval #${apr.id}: ${apr.resourceLabel}`,
          metadata: { note },
        });
        return res.json({ approval: rejected });
      }

      // Revalidate exact payload hash binding before execution
      const parsedPayload = JSON.parse(apr.payloadJson) as Record<string, unknown>;
      const recomputedHash = hashPayload(parsedPayload);
      if (recomputedHash !== apr.payloadHash) {
        await db
          .update(approvalRequests)
          .set({
            status: 'failed',
            decisionNote: 'Payload hash mismatch',
            executionError: 'Canonical SHA-256 payload verification failed',
          })
          .where(eq(approvalRequests.id, apr.id));
        await recordAuditEvent({
          tenantId: req.tenant!.id,
          actorType: 'system',
          actorId: 'approval_gate',
          eventType: 'approval_hash_mismatch',
          resourceType: 'approval_request',
          resourceId: apr.id,
          outcome: 'denied',
          correlationId,
          summary: `Blocked approval #${apr.id} due to payload hash mismatch`,
        });
        return res.status(409).json({ error: 'Payload integrity verification failed' });
      }

      // Execute approved sensitive mutation once within tenant boundary
      if (apr.actionType === 'refund_order' || apr.actionType === 'cancel_order') {
        const orderId = Number(parsedPayload.orderId);
        const newStatus = apr.actionType === 'refund_order' ? 'refunded' : 'cancelled';
        await db
          .update(orders)
          .set({ status: newStatus, lastSyncedAt: new Date() })
          .where(and(eq(orders.id, orderId), eq(orders.tenantId, req.tenant!.id)));
      } else if (apr.actionType === 'price_change') {
        const productId = Number(parsedPayload.productId);
        const proposedPrice = Number(parsedPayload.proposedPrice);
        await db
          .update(products)
          .set({ price: proposedPrice, lastSyncedAt: new Date() })
          .where(and(eq(products.id, productId), eq(products.tenantId, req.tenant!.id)));
      }

      const [executed] = await db
        .update(approvalRequests)
        .set({
          status: 'executed',
          decidedByEmail: req.authUser!.email,
          decisionNote: note || 'Approved and executed after payload revalidation',
          decidedAt: new Date(),
          executedAt: new Date(),
        })
        .where(eq(approvalRequests.id, apr.id))
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'approval_approved',
        resourceType: apr.resourceType,
        resourceId: apr.resourceId,
        outcome: 'success',
        correlationId,
        summary: `Approved & executed #${apr.id}: ${apr.impactSummary}`,
        metadata: { actionType: apr.actionType, payloadHash: apr.payloadHash.slice(0, 12) },
      });

      return res.json({ approval: executed });
    } catch (error) {
      console.error('Approval decision error:', error);
      return res.status(500).json({ error: 'Failed to process approval decision' });
    }
  }
);

app.get(
  '/api/audit',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
  try {
    const outcomeFilter = typeof req.query.outcome === 'string' ? req.query.outcome : '';
    const rows = await db
      .select()
      .from(auditEvents)
      .where(
        outcomeFilter && ['success', 'denied', 'failed', 'escalated'].includes(outcomeFilter)
          ? and(
              eq(auditEvents.tenantId, req.tenant!.id),
              eq(auditEvents.outcome, outcomeFilter)
            )
          : eq(auditEvents.tenantId, req.tenant!.id)
      )
      .orderBy(desc(auditEvents.createdAt))
      .limit(80);
    return res.json({ events: rows });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    return res.status(500).json({ error: 'Failed to load activity log' });
  }
});

// ============================================================
// SETTINGS, TEAM RBAC, USAGE METERING & SIGNED WEBHOOK VERIFIER
// ============================================================

app.get('/api/settings/overview', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  try {
    const [team, usage, channels] = await Promise.all([
      db
        .select()
        .from(memberships)
        .where(eq(memberships.tenantId, req.tenant!.id))
        .orderBy(memberships.createdAt),
      db
        .select()
        .from(usageRecords)
        .where(eq(usageRecords.tenantId, req.tenant!.id))
        .orderBy(desc(usageRecords.createdAt))
        .limit(30),
      db
        .select()
        .from(channelConnections)
        .where(eq(channelConnections.tenantId, req.tenant!.id)),
    ]);

    return res.json({
      tenant: req.tenant,
      currentRole: req.membership!.role,
      team,
      usage,
      channels,
      whatsappConfigured: Boolean(env.WHATSAPP_VERIFY_TOKEN),
      geminiConfigured: env.hasGeminiKey,
    });
  } catch (error) {
    console.error('Error loading settings:', error);
    return res.status(500).json({ error: 'Failed to load workspace settings' });
  }
});

app.post(
  '/api/settings/team/invite',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const memberName = String(req.body?.memberName || '').trim().slice(0, 100);
    const role = ['admin', 'sales', 'support', 'operations'].includes(req.body?.role)
      ? req.body.role
      : null;

    if (!email.includes('@') || !role) {
      return res.status(400).json({ error: 'Valid email and role are required' });
    }
    try {
      const [created] = await db
        .insert(memberships)
        .values({
          tenantId: req.tenant!.id,
          userId: null,
          invitedEmail: email,
          memberName: memberName || email.split('@')[0],
          role,
          status: 'invited',
        })
        .returning();

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'team_member_invited',
        resourceType: 'membership',
        resourceId: created.id,
        outcome: 'success',
        summary: `Invited ${email} with role "${role}"`,
      });
      return res.status(201).json({ member: created });
    } catch (error) {
      console.error('Failed to invite member:', error);
      return res.status(500).json({ error: 'Failed to invite team member' });
    }
  }
);

app.patch(
  '/api/settings/team/:id/role',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const membershipId = Number.parseInt(String(req.params.id), 10);
    const role = ['owner', 'admin', 'sales', 'support', 'operations'].includes(req.body?.role)
      ? req.body.role
      : null;
    if (Number.isNaN(membershipId) || !role) {
      return res.status(400).json({ error: 'Invalid membership or role' });
    }
    try {
      const [updated] = await db
        .update(memberships)
        .set({ role })
        .where(
          and(eq(memberships.id, membershipId), eq(memberships.tenantId, req.tenant!.id))
        )
        .returning();
      if (!updated) return res.status(404).json({ error: 'Member not found' });

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'user',
        actorId: req.authUser!.email,
        eventType: 'member_role_updated',
        resourceType: 'membership',
        resourceId: updated.id,
        outcome: 'success',
        summary: `Changed role for ${updated.invitedEmail} to "${role}"`,
      });
      return res.json({ member: updated });
    } catch (error) {
      console.error('Failed to change role:', error);
      return res.status(500).json({ error: 'Failed to update role' });
    }
  }
);

// Signed Webhook Gateway (HMAC-SHA256 + 300s Replay Window + Idempotency)
const inboundWebhookSchema = z.object({
  eventType: z.string().min(2).max(80),
  idempotencyKey: z.string().min(4).max(120),
  customerName: z.string().min(1).max(120).optional().default('Inbound Customer'),
  text: z.string().min(1).max(2000),
});

app.post('/api/webhooks/inbound/:tenantSlug', rateLimit(60, 60_000), async (req, res) => {
  const tenantSlug = String(req.params.tenantSlug || '').trim();
  const signatureHeader = String(req.headers['x-bizmate-signature'] || '');
  const timestampHeader = String(req.headers['x-bizmate-timestamp'] || '');
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || JSON.stringify(req.body || {});

  try {
    const [tenantRow] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    if (!tenantRow) {
      return res.status(404).json({ error: 'Workspace webhook target not found' });
    }

    const sigCheck = verifyWebhookSignatureAndWindow({
      tenantSecretHash: tenantRow.webhookSecretHash,
      timestampHeader,
      signatureHeader,
      rawBody,
    });

    if (!sigCheck.valid) {
      await recordAuditEvent({
        tenantId: tenantRow.id,
        actorType: 'webhook',
        actorId: 'inbound_gateway',
        eventType: 'webhook_signature_rejected',
        resourceType: 'webhook',
        resourceId: tenantSlug,
        outcome: 'denied',
        summary: sigCheck.reason || 'Webhook signature rejected',
      });
      return res.status(401).json({ error: sigCheck.reason || 'Invalid webhook signature' });
    }

    const parsed = inboundWebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid inbound webhook payload' });
    }

    const idem = await checkAndRecordWebhookIdempotency(
      tenantRow.id,
      parsed.data.idempotencyKey,
      parsed.data.eventType
    );
    if (idem.duplicate) {
      await recordAuditEvent({
        tenantId: tenantRow.id,
        actorType: 'webhook',
        actorId: 'inbound_gateway',
        eventType: 'webhook_replay_blocked',
        resourceType: 'webhook',
        resourceId: parsed.data.idempotencyKey,
        outcome: 'denied',
        summary: `Blocked duplicate webhook replay (${parsed.data.idempotencyKey})`,
      });
      return res.status(409).json({
        error: 'Duplicate webhook delivery rejected by idempotency guard',
        idempotencyKey: parsed.data.idempotencyKey,
      });
    }

    const [conv] = await db
      .insert(conversations)
      .values({
        tenantId: tenantRow.id,
        customerName: parsed.data.customerName,
        channel: 'whatsapp_native',
        externalThreadId: parsed.data.idempotencyKey,
        status: 'open',
        assignedAgent: 'support',
      })
      .returning();

    await db.insert(messages).values({
      tenantId: tenantRow.id,
      conversationId: conv.id,
      senderType: 'customer',
      senderName: parsed.data.customerName,
      body: parsed.data.text,
      factLabel: 'verified_data',
      isApprovedToSend: true,
    });

    const jobId = await enqueueAutomationJob(tenantRow.id, 'process_inbound_inquiry', {
      conversationId: conv.id,
      eventType: parsed.data.eventType,
    });

    await recordAuditEvent({
      tenantId: tenantRow.id,
      actorType: 'webhook',
      actorId: 'inbound_gateway',
      eventType: 'webhook_verified_processed',
      resourceType: 'conversation',
      resourceId: conv.id,
      outcome: 'success',
      summary: `Accepted signed webhook ${parsed.data.eventType} (job #${jobId})`,
    });

    return res.status(202).json({
      accepted: true,
      conversationId: conv.id,
      jobId,
      idempotencyKey: parsed.data.idempotencyKey,
    });
  } catch (error) {
    console.error('Inbound webhook error:', error);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
});

app.post(
  '/api/webhooks/simulate-signed',
  requireAuth,
  requireTenantContext,
  requireRole(['owner', 'admin']),
  async (req: AuthRequest, res) => {
    const tamperSignature = Boolean(req.body?.tamperSignature);
    const replaySameKey = Boolean(req.body?.replaySameKey);
    const fixedKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '';

    try {
      const [tenantRow] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, req.tenant!.id))
        .limit(1);
      if (!tenantRow) return res.status(404).json({ error: 'Tenant not found' });

      const timestamp = String(Math.floor(Date.now() / 1000));
      const idempotencyKey =
        replaySameKey && fixedKey ? fixedKey : `wh_${crypto.randomBytes(6).toString('hex')}`;
      const bodyObj = {
        eventType: 'whatsapp.inbound_inquiry',
        customerName: 'Tarek Nabil',
        text: 'Do you have Laptop 15" Pro available for Cairo delivery?',
      };
      const rawBody = JSON.stringify(bodyObj);
      const signingKey = deriveTenantWebhookKey(tenantRow.webhookSecretHash);
      const validSig = crypto
        .createHmac('sha256', signingKey)
        .update(`${timestamp}.${rawBody}`)
        .digest('hex');

      const sentSig = tamperSignature ? `${validSig.slice(0, -4)}dead` : validSig;
      const sigCheck = verifyWebhookSignatureAndWindow({
        tenantSecretHash: tenantRow.webhookSecretHash,
        timestampHeader: timestamp,
        signatureHeader: sentSig,
        rawBody,
      });

      if (!sigCheck.valid) {
        await recordAuditEvent({
          tenantId: req.tenant!.id,
          actorType: 'webhook',
          actorId: 'inbound_gateway',
          eventType: 'webhook_signature_rejected',
          resourceType: 'webhook',
          resourceId: idempotencyKey,
          outcome: 'denied',
          summary: 'Rejected inbound webhook with invalid HMAC-SHA256 signature',
        });
        return res.status(401).json({
          verified: false,
          reason: 'Invalid HMAC-SHA256 signature rejected by gateway',
          idempotencyKey,
        });
      }

      const idem = await checkAndRecordWebhookIdempotency(
        req.tenant!.id,
        idempotencyKey,
        bodyObj.eventType
      );
      if (idem.duplicate) {
        await recordAuditEvent({
          tenantId: req.tenant!.id,
          actorType: 'webhook',
          actorId: 'inbound_gateway',
          eventType: 'webhook_replay_blocked',
          resourceType: 'webhook',
          resourceId: idempotencyKey,
          outcome: 'denied',
          summary: `Blocked duplicate webhook replay for idempotency key ${idempotencyKey}`,
        });
        return res.status(409).json({
          verified: false,
          reason: `Idempotency guard blocked duplicate replay (${idempotencyKey})`,
          idempotencyKey,
        });
      }

      await recordAuditEvent({
        tenantId: req.tenant!.id,
        actorType: 'webhook',
        actorId: 'inbound_gateway',
        eventType: 'webhook_verified_processed',
        resourceType: 'webhook',
        resourceId: idempotencyKey,
        outcome: 'success',
        summary: `Verified HMAC-SHA256 webhook (${bodyObj.eventType}) with replay protection`,
      });

      return res.json({
        verified: true,
        idempotencyKey,
        timestamp,
        signaturePrefix: `${validSig.slice(0, 16)}...`,
        message: 'HMAC-SHA256 signature verified, timestamp in window, idempotency recorded.',
      });
    } catch (error) {
      console.error('Webhook verification test error:', error);
      return res.status(500).json({ error: 'Webhook verification failed' });
    }
  }
);

// ============================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================

let migrationsPromise: Promise<void> | null = null;
export function ensureMigrations(): Promise<void> {
  if (!migrationsPromise) {
    migrationsPromise = ensureDbReady()
      .then(() => runMigrations())
      .then(() => undefined)
      .catch((err) => {
        migrationsPromise = null;
        throw err;
      });
  }
  return migrationsPromise;
}

export async function startServer() {
  await ensureMigrations();

  if (env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BizMate AI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start BizMate AI server:', err);
    process.exit(1);
  });
}
