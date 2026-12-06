import { Request, Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { memberships, tenants, users } from '../db/schema.ts';
import { recordAuditEvent } from '../server/audit.ts';

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  language: string;
  theme: string;
}

export interface TenantRecord {
  id: number;
  slug: string;
  name: string;
  nameAr: string;
  industry: string;
  currency: string;
  plan: string;
  monthlyTokenLimit: number;
  delayThresholdHours: number;
  isSampleData: boolean;
}

export interface MembershipRecord {
  id: number;
  tenantId: number;
  userId: number | null;
  invitedEmail: string;
  memberName: string;
  role: string;
  status: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserRecord;
  tenant?: TenantRecord;
  membership?: MembershipRecord;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty bearer token' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@user.local`).toLowerCase();
    const displayName = decoded.name || email.split('@')[0];

    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
        },
      })
      .returning();

    req.authUser = {
      id: upserted.id,
      uid: upserted.uid,
      email: upserted.email,
      displayName: upserted.displayName,
      language: upserted.language,
      theme: upserted.theme,
    };
    return next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireTenantContext = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const rawTenantHeader = req.headers['x-tenant-id'];
  const requestedTenantId =
    typeof rawTenantHeader === 'string' && rawTenantHeader.trim() !== ''
      ? Number.parseInt(rawTenantHeader, 10)
      : null;

  if (rawTenantHeader && (requestedTenantId === null || Number.isNaN(requestedTenantId))) {
    return res.status(400).json({ error: 'Invalid tenant identifier' });
  }

  try {
    let rows;
    if (requestedTenantId !== null) {
      rows = await db
        .select({
          membership: memberships,
          tenant: tenants,
        })
        .from(memberships)
        .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
        .where(
          and(
            eq(memberships.userId, req.authUser.id),
            eq(memberships.tenantId, requestedTenantId),
            eq(memberships.status, 'active')
          )
        )
        .limit(1);

      if (rows.length === 0) {
        const [targetTenant] = await db
          .select({ id: tenants.id })
          .from(tenants)
          .where(eq(tenants.id, requestedTenantId))
          .limit(1);
        if (targetTenant) {
          await recordAuditEvent({
            tenantId: targetTenant.id,
            actorType: 'user',
            actorId: req.authUser.email,
            eventType: 'cross_tenant_access_denied',
            resourceType: 'tenant',
            resourceId: requestedTenantId,
            outcome: 'denied',
            summary: `Denied unauthorized cross-tenant access attempt by ${req.authUser.email}`,
            metadata: { path: req.path, method: req.method },
          });
        }
        return res
          .status(403)
          .json({ error: 'Forbidden: You do not have access to the requested workspace' });
      }
    } else {
      rows = await db
        .select({
          membership: memberships,
          tenant: tenants,
        })
        .from(memberships)
        .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
        .where(
          and(eq(memberships.userId, req.authUser.id), eq(memberships.status, 'active'))
        )
        .limit(1);

      if (rows.length === 0) {
        return res.status(403).json({ error: 'No active workspace membership found' });
      }
    }

    const row = rows[0];
    req.membership = row.membership;
    req.tenant = {
      id: row.tenant.id,
      slug: row.tenant.slug,
      name: row.tenant.name,
      nameAr: row.tenant.nameAr,
      industry: row.tenant.industry,
      currency: row.tenant.currency,
      plan: row.tenant.plan,
      monthlyTokenLimit: row.tenant.monthlyTokenLimit,
      delayThresholdHours: row.tenant.delayThresholdHours,
      isSampleData: row.tenant.isSampleData,
    };
    return next();
  } catch (error) {
    console.error('Failed to resolve tenant context:', error);
    return res.status(500).json({ error: 'Failed to resolve workspace context' });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.membership || !req.tenant || !req.authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.membership.role)) {
      await recordAuditEvent({
        tenantId: req.tenant.id,
        actorType: 'user',
        actorId: req.authUser.email,
        eventType: 'rbac_permission_denied',
        resourceType: 'route',
        resourceId: req.path,
        outcome: 'denied',
        summary: `Role "${req.membership.role}" attempted restricted action on ${req.method} ${req.path}`,
        metadata: { allowedRoles, actualRole: req.membership.role },
      });
      return res.status(403).json({
        error: `Forbidden: Requires one of roles [${allowedRoles.join(', ')}]. Your role is "${req.membership.role}".`,
      });
    }
    return next();
  };
};
