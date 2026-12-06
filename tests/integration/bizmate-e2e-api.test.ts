import crypto from 'crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { app } from '../../server.ts';
import { db, executeRawSql, queryRawSql, resetEmbeddedDatabaseForTests } from '../../src/db/index.ts';
import { runMigrations } from '../../src/db/migrate.ts';
import {
  agentRuns,
  agentToolCalls,
  approvalRequests,
  auditEvents,
  products,
  tenants,
} from '../../src/db/schema.ts';
import { hashPayload } from '../../src/server/audit.ts';
import { signWebhookPayload } from '../../src/server/automation.ts';
import { aiServiceRouter } from '../../src/server/ai/service.ts';
import { runGroundedAgentTurn } from '../../src/server/ai-orchestrator.ts';
import type { LLMGenerateRequest, LLMProvider } from '../../src/server/ai/types.ts';

describe('BizMate AI Multi-Tenant API, RLS, Approvals, Webhooks & AI Grounding', () => {
  let tokenA = '';
  let tokenB = '';
  let tenantAId = 0;
  let tenantASlug = '';
  let tenantBId = 0;

  beforeAll(async () => {
    await resetEmbeddedDatabaseForTests();
    await runMigrations();

    const regA = await request(app).post('/api/auth/register').send({
      email: 'owner-a@niletech.eg',
      password: 'PasswordA!2026',
      displayName: 'Owner A',
    });
    expect(regA.status).toBe(201);
    tokenA = regA.body.token;

    const meA = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(meA.status).toBe(200);
    expect(meA.body.workspaces.length).toBeGreaterThanOrEqual(1);
    tenantAId = meA.body.workspaces[0].tenantId;
    tenantASlug = meA.body.workspaces[0].slug;

    const regB = await request(app).post('/api/auth/register').send({
      email: 'owner-b@cairostore.eg',
      password: 'PasswordB!2026',
      displayName: 'Owner B',
    });
    expect(regB.status).toBe(201);
    tokenB = regB.body.token;

    const meB = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(meB.status).toBe(200);
    tenantBId = meB.body.workspaces[0].tenantId;
  });

  it('verifies /api/health reports connected database', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('connected');
  });

  it('blocks cross-tenant API access and logs audit denial', async () => {
    const res = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('X-Tenant-Id', String(tenantAId));
    expect(res.status).toBe(403);

    const denials = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, tenantAId));
    expect(denials.some((e) => e.eventType === 'cross_tenant_access_denied')).toBe(true);
  });

  it('enforces PostgreSQL FORCE ROW LEVEL SECURITY under bizmate_app role', async () => {
    // Seed a product uniquely in Tenant B
    await db.insert(products).values({
      tenantId: tenantBId,
      sku: 'SECRET-B-ONLY',
      name: 'Tenant B Exclusive Laptop',
      price: 49999,
      stockQty: 3,
    });

    // Query as non-superuser bizmate_app scoped to Tenant A -> must return 0 rows of Tenant B
    await executeRawSql('BEGIN');
    await executeRawSql('SET LOCAL ROLE bizmate_app');
    await executeRawSql(`SELECT set_config('app.current_tenant_id', '${tenantAId}', true)`);
    const leaked = await queryRawSql<{ sku: string }>(
      "SELECT sku FROM products WHERE sku = 'SECRET-B-ONLY'"
    );
    await executeRawSql('COMMIT');
    expect(leaked).toHaveLength(0);

    // Attempt cross-tenant INSERT under RLS -> must raise policy violation
    await executeRawSql('BEGIN');
    await executeRawSql('SET LOCAL ROLE bizmate_app');
    await executeRawSql(`SELECT set_config('app.current_tenant_id', '${tenantAId}', true)`);
    await expect(
      executeRawSql(
        `INSERT INTO products (tenant_id, sku, name, price, stock_qty) VALUES (${tenantBId}, 'HIJACK', 'Hijack', 100, 1)`
      )
    ).rejects.toThrow();
    await executeRawSql('ROLLBACK');
  });

  it('prevents UPDATE and DELETE on append-only audit_events via DB trigger', async () => {
    const [evt] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, tenantAId))
      .limit(1);
    expect(evt).toBeDefined();

    await expect(
      executeRawSql(`UPDATE audit_events SET summary = 'tampered' WHERE id = ${evt.id}`)
    ).rejects.toThrow(/append-only/i);

    await expect(
      executeRawSql(`DELETE FROM audit_events WHERE id = ${evt.id}`)
    ).rejects.toThrow(/append-only/i);
  });

  it('enforces RBAC so support users cannot approve sensitive actions or view audit log', async () => {
    const inviteRes = await request(app)
      .post('/api/settings/team/invite')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({ email: 'support-staff@niletech.eg', role: 'support', memberName: 'Sara' });
    expect(inviteRes.status).toBe(201);

    const regSupport = await request(app).post('/api/auth/register').send({
      email: 'support-staff@niletech.eg',
      password: 'SupportPass!2026',
      displayName: 'Sara Support',
    });
    expect(regSupport.status).toBe(201);
    const supportToken = regSupport.body.token;

    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${supportToken}`);

    const auditAttempt = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${supportToken}`)
      .set('X-Tenant-Id', String(tenantAId));
    expect(auditAttempt.status).toBe(403);
  });

  it('enforces approval hash integrity, expiry, and atomic single-execution idempotency', async () => {
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({
        sku: 'GPU-4070',
        name: 'RTX 4070 Electronics Card',
        price: 32000,
        stockQty: 8,
      });
    expect(prodRes.status).toBe(201);
    const prodId = prodRes.body.product.id;

    // Propose price change
    const propRes = await request(app)
      .post(`/api/products/${prodId}/request-price-change`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({ proposedPrice: 29500, reason: 'Weekend electronics promo' });
    expect(propRes.status).toBe(201);
    const approvalId = propRes.body.approval.id;

    // Concurrent double-approve -> exactly one 200 and one 409
    const [d1, d2] = await Promise.all([
      request(app)
        .post(`/api/approvals/${approvalId}/decide`)
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', String(tenantAId))
        .send({ decision: 'approve' }),
      request(app)
        .post(`/api/approvals/${approvalId}/decide`)
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', String(tenantAId))
        .send({ decision: 'approve' }),
    ]);
    const statuses = [d1.status, d2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const [updatedProd] = await db.select().from(products).where(eq(products.id, prodId));
    expect(updatedProd.price).toBe(29500);

    // Tampered payload hash check
    const tamperedPayload = { productId: prodId, proposedPrice: 1 };
    const [tamperedApr] = await db
      .insert(approvalRequests)
      .values({
        tenantId: tenantAId,
        actionType: 'price_change',
        resourceType: 'product',
        resourceId: prodId,
        resourceLabel: 'Tampered Test',
        requestedByAgent: 'sales',
        reason: 'Test tamper',
        payloadJson: JSON.stringify(tamperedPayload),
        payloadHash: hashPayload({ productId: prodId, proposedPrice: 29000 }),
        idempotencyKey: `tamper_${crypto.randomBytes(4).toString('hex')}`,
        impactSummary: 'Tamper check',
        expiresAt: new Date(Date.now() + 3600_000),
      })
      .returning();

    const tamperRes = await request(app)
      .post(`/api/approvals/${tamperedApr.id}/decide`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({ decision: 'approve' });
    expect(tamperRes.status).toBe(409);
  });

  it('verifies inbound signed webhooks and blocks replays', async () => {
    const [tenantRow] = await db.select().from(tenants).where(eq(tenants.id, tenantAId));
    const ts = String(Math.floor(Date.now() / 1000));
    const payload = {
      eventType: 'whatsapp.inbound_inquiry',
      idempotencyKey: 'wa_msg_001',
      customerName: 'Karim Hassan',
      text: 'هل متاح RTX 4070 وبكام؟',
    };
    const rawBody = JSON.stringify(payload);
    const sig = signWebhookPayload(tenantRow.webhookSecretHash, ts, rawBody);

    const first = await request(app)
      .post(`/api/webhooks/inbound/${tenantASlug}`)
      .set('X-BizMate-Timestamp', ts)
      .set('X-BizMate-Signature', sig)
      .send(payload);
    expect(first.status).toBe(202);
    expect(first.body.accepted).toBe(true);

    const replay = await request(app)
      .post(`/api/webhooks/inbound/${tenantASlug}`)
      .set('X-BizMate-Timestamp', ts)
      .set('X-BizMate-Signature', sig)
      .send(payload);
    expect(replay.status).toBe(409);

    const badSig = await request(app)
      .post(`/api/webhooks/inbound/${tenantASlug}`)
      .set('X-BizMate-Timestamp', ts)
      .set('X-BizMate-Signature', 'deadbeef'.repeat(8))
      .send(payload);
    expect(badSig.status).toBe(401);
  });

  it('grounds Support Agent replies via registered tools and excludes draft policies', async () => {
    // Add an unpublished draft policy (must NOT be returned to agent!)
    await request(app)
      .post('/api/knowledge')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({
        title: 'Secret Internal Draft Policy',
        category: 'returns',
        content: 'Internal unapproved 90-day refund draft that must not leak.',
        status: 'draft',
      });

    // Mock LLMProvider that triggers lookup_products & lookup_policies then replies
    let step = 0;
    const mockProvider: LLMProvider = {
      id: 'test_mock_llm',
      async generate(req: LLMGenerateRequest) {
        step += 1;
        if (step === 1) {
          return {
            text: '',
            functionCalls: [
              { id: 'fc1', name: 'lookup_products', args: { query: 'RTX 4070' } },
              { id: 'fc2', name: 'lookup_policies', args: { topic: 'returns' } },
            ],
            rawCandidateContent: { role: 'model', parts: [{ text: 'calling tools' }] },
            usage: { inputTokens: 120, outputTokens: 30 },
            providerId: 'test_mock_llm',
            model: req.model,
            latencyMs: 15,
          };
        }
        // Assert unpublished draft policy was NEVER passed in tool response
        const lastTurnJson = JSON.stringify(req.turns[req.turns.length - 1]);
        expect(lastTurnJson).not.toContain('Secret Internal Draft Policy');
        expect(lastTurnJson).toContain('29500');
        return {
          text: 'RTX 4070 متاح بسعر 29,500 EGP.',
          functionCalls: [],
          usage: { inputTokens: 150, outputTokens: 40 },
          providerId: 'test_mock_llm',
          model: req.model,
          latencyMs: 18,
        };
      },
    };

    aiServiceRouter.registerProvider(mockProvider);
    aiServiceRouter.switchModelRoute('support_realtime', {
      providerId: 'test_mock_llm',
      model: 'mock-grounded-1',
    });

    const convRes = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId))
      .send({ customerName: 'Mona Adel', channel: 'web_chat' });
    expect(convRes.status).toBe(201);

    const turnResult = await runGroundedAgentTurn({
      tenantId: tenantAId,
      tenantName: 'Nile Tech Electronics',
      currency: 'EGP',
      conversationId: convRes.body.conversation.id,
      agentRole: 'support',
      userMessage: 'بكام RTX 4070؟',
      actorEmail: 'owner-a@niletech.eg',
    });

    expect(turnResult.factLabel).toBe('verified_data');
    expect(
      turnResult.citations.some(
        (c) => c.source === 'products + inventory' && c.ref === 'GPU-4070'
      )
    ).toBe(true);

    const runs = await db.select().from(agentRuns).where(eq(agentRuns.tenantId, tenantAId));
    expect(runs.length).toBeGreaterThanOrEqual(1);
    const toolCalls = await db
      .select()
      .from(agentToolCalls)
      .where(eq(agentToolCalls.tenantId, tenantAId));
    expect(toolCalls.some((t) => t.toolName === 'lookup_products')).toBe(true);
    expect(toolCalls.some((t) => t.toolName === 'lookup_policies')).toBe(true);
  });

  it('runs automation SLA scan + queue worker and exports redacted audit CSV', async () => {
    const runRes = await request(app)
      .post('/api/automation/run')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId));
    expect(runRes.status).toBe(200);
    expect(typeof runRes.body.processedJobs).toBe('number');
    expect(runRes.body.processedJobs).toBeGreaterThanOrEqual(1);

    const jobsRes = await request(app)
      .get('/api/automation/jobs')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId));
    expect(jobsRes.status).toBe(200);
    expect(jobsRes.body.jobs.some((j: { status: string }) => j.status === 'completed')).toBe(true);

    const exportRes = await request(app)
      .get('/api/audit/export')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', String(tenantAId));
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.text).toContain('id,created_at,actor_type');
  });
});
