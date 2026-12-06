import crypto from 'crypto';
import { db } from '../db/index.ts';
import { auditEvents } from '../db/schema.ts';

export function hashPayload(payload: unknown): string {
  const canonical = stableStringify(payload);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

export function createCorrelationId(prefix = 'cor'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function redactMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const redacted: Record<string, unknown> = {};
  const blocked = /secret|token|password|apikey|authorization|cookie/i;
  for (const [key, value] of Object.entries(input)) {
    if (blocked.test(key)) {
      redacted[key] = '[REDACTED]';
    } else if (typeof value === 'string' && value.length > 240) {
      redacted[key] = `${value.slice(0, 240)}...`;
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}

export interface AuditInput {
  tenantId: number;
  actorType: 'user' | 'agent' | 'system' | 'webhook';
  actorId: string;
  eventType: string;
  resourceType: string;
  resourceId: string | number;
  outcome: 'success' | 'denied' | 'failed' | 'escalated';
  correlationId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditEvent(input: AuditInput): Promise<string> {
  const correlationId = input.correlationId || createCorrelationId();
  try {
    await db.insert(auditEvents).values({
      tenantId: input.tenantId,
      actorType: input.actorType,
      actorId: input.actorId,
      eventType: input.eventType,
      resourceType: input.resourceType,
      resourceId: String(input.resourceId),
      outcome: input.outcome,
      correlationId,
      summary: input.summary,
      metadataJson: JSON.stringify(redactMetadata(input.metadata || {})),
    });
  } catch (err) {
    console.error('Failed to persist audit event:', err);
  }
  return correlationId;
}
