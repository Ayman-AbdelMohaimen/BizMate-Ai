import crypto from 'crypto';
import { and, eq, lt, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { automationJobs, orders, tenants, webhookReceipts } from '../db/schema.ts';
import { env } from './env.ts';
import { recordAuditEvent } from './audit.ts';

export function deriveTenantWebhookKey(tenantSecretHash: string): string {
  return crypto
    .createHmac('sha256', env.WEBHOOK_SIGNING_SALT)
    .update(tenantSecretHash)
    .digest('hex');
}

export function signWebhookPayload(
  tenantSecretHash: string,
  timestampSeconds: string,
  rawBody: string
): string {
  const key = deriveTenantWebhookKey(tenantSecretHash);
  return crypto
    .createHmac('sha256', key)
    .update(`${timestampSeconds}.${rawBody}`)
    .digest('hex');
}

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: string;
}

export function verifyWebhookSignatureAndWindow(params: {
  tenantSecretHash: string;
  timestampHeader: string;
  signatureHeader: string;
  rawBody: string;
  maxSkewSeconds?: number;
}): WebhookVerifyResult {
  const maxSkew = params.maxSkewSeconds ?? 300;
  const tsNum = Number.parseInt(params.timestampHeader, 10);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: 'Invalid or missing X-BizMate-Timestamp header' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > maxSkew) {
    return { valid: false, reason: 'Webhook timestamp outside 300s replay window' };
  }

  const expectedHex = signWebhookPayload(
    params.tenantSecretHash,
    String(tsNum),
    params.rawBody
  );
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(params.signatureHeader.trim(), 'hex');

  if (
    expectedBuf.length === 0 ||
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature' };
  }

  return { valid: true };
}

export async function checkAndRecordWebhookIdempotency(
  tenantId: number,
  idempotencyKey: string,
  eventType: string
): Promise<{ duplicate: boolean }> {
  const existing = await db
    .select({ id: webhookReceipts.id })
    .from(webhookReceipts)
    .where(
      and(
        eq(webhookReceipts.tenantId, tenantId),
        eq(webhookReceipts.idempotencyKey, idempotencyKey)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return { duplicate: true };
  }

  await db.insert(webhookReceipts).values({
    tenantId,
    idempotencyKey,
    eventType,
    status: 'processed',
  });

  return { duplicate: false };
}

export async function enqueueAutomationJob(
  tenantId: number,
  jobType: string,
  payload: Record<string, unknown>
): Promise<number> {
  const [created] = await db
    .insert(automationJobs)
    .values({
      tenantId,
      jobType,
      payloadJson: JSON.stringify(payload),
      status: 'queued',
    })
    .returning();
  return created.id;
}

export async function scanAndFlagDelayedOrders(tenantId: number): Promise<{
  checked: number;
  flagged: number;
}> {
  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenant) return { checked: 0, flagged: 0 };

  const cutoff = new Date(Date.now() - tenant.delayThresholdHours * 3600 * 1000);
  const candidates = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.tenantId, tenantId),
        lt(orders.orderedAt, cutoff),
        ne(orders.status, 'delivered'),
        ne(orders.status, 'cancelled'),
        ne(orders.status, 'refunded'),
        ne(orders.status, 'delayed')
      )
    );

  for (const ord of candidates) {
    await db
      .update(orders)
      .set({
        status: 'delayed',
        exceptionReason:
          ord.exceptionReason || `Exceeded ${tenant.delayThresholdHours}h SLA threshold`,
        lastSyncedAt: new Date(),
      })
      .where(and(eq(orders.id, ord.id), eq(orders.tenantId, tenantId)));

    await recordAuditEvent({
      tenantId,
      actorType: 'system',
      actorId: 'automation_worker',
      eventType: 'order_exception_detected',
      resourceType: 'order',
      resourceId: ord.id,
      outcome: 'success',
      summary: `Order #${ord.orderNumber} flagged delayed (> ${tenant.delayThresholdHours}h)`,
    });
  }

  return { checked: candidates.length, flagged: candidates.length };
}
