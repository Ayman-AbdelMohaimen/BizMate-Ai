import fs from 'fs';
import path from 'path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { env } from '../server/env.ts';

export type BizMateDb =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

declare global {
  var _postgresPool: Pool | undefined;
  var _pgliteClient: PGlite | undefined;
  var _bizmateDb: BizMateDb | undefined;
}

function initDatabase(): { db: BizMateDb; mode: 'postgres' | 'pglite' } {
  if (global._bizmateDb) {
    return {
      db: global._bizmateDb,
      mode: env.hasExternalPostgres ? 'postgres' : 'pglite',
    };
  }

  if (env.hasExternalPostgres) {
    const isLocalHost =
      env.DATABASE_URL.includes('localhost') ||
      env.DATABASE_URL.includes('127.0.0.1') ||
      env.SQL_HOST === 'localhost' ||
      env.SQL_HOST === '127.0.0.1';
    const poolMax = process.env.VERCEL ? 5 : 10;

    const pool =
      global._postgresPool ??
      new Pool(
        env.DATABASE_URL
          ? {
              connectionString: env.DATABASE_URL,
              max: poolMax,
              connectionTimeoutMillis: 15000,
              ssl: isLocalHost ? false : { rejectUnauthorized: false },
            }
          : {
              host: env.SQL_HOST,
              port: env.SQL_PORT,
              user: env.SQL_USER,
              password: env.SQL_PASSWORD,
              database: env.SQL_DB_NAME,
              max: poolMax,
              connectionTimeoutMillis: 15000,
              ssl: isLocalHost ? false : { rejectUnauthorized: false },
            }
      );

    pool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
    global._postgresPool = pool;
    global._bizmateDb = drizzlePg(pool, { schema });
    return { db: global._bizmateDb, mode: 'postgres' };
  }

  if (process.env.VERCEL) {
    throw new Error(
      'Vercel deployment requires DATABASE_URL (Supabase or PostgreSQL) in Environment Variables.'
    );
  }

  // Embedded PostgreSQL (PGlite) for local dev/test when external Postgres isn't provisioned
  const dataDir =
    env.NODE_ENV === 'test' ? undefined : path.resolve(process.cwd(), env.PGLITE_DIR);
  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const client = global._pgliteClient ?? new PGlite(dataDir);
  global._pgliteClient = client;
  global._bizmateDb = drizzlePglite(client, { schema });
  return { db: global._bizmateDb, mode: 'pglite' };
}

initDatabase();

export const db: BizMateDb = new Proxy({} as BizMateDb, {
  get(_target, prop, receiver) {
    const active = initDatabase().db as unknown as Record<PropertyKey, unknown>;
    const value = Reflect.get(active, prop, receiver);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});

export const dbMode: 'postgres' | 'pglite' = env.hasExternalPostgres ? 'postgres' : 'pglite';

export async function executeRawSql(sqlText: string): Promise<void> {
  if (global._pgliteClient) {
    await global._pgliteClient.exec(sqlText);
    return;
  }
  if (global._postgresPool) {
    await global._postgresPool.query(sqlText);
    return;
  }
  throw new Error('No database client available for raw SQL execution');
}

export async function queryRawSql<T extends Record<string, unknown>>(
  sqlText: string,
  params: unknown[] = []
): Promise<T[]> {
  if (global._pgliteClient) {
    const res = await global._pgliteClient.query<T>(sqlText, params);
    return res.rows;
  }
  if (global._postgresPool) {
    const res = await global._postgresPool.query<T>(sqlText, params);
    return res.rows;
  }
  throw new Error('No database client available for SQL query');
}

/**
 * Executes a callback inside a transaction with PostgreSQL RLS session variables set
 * (`app.current_tenant_id` and optionally `app.current_user_id`), failing closed if unset.
 */
export async function withTenantTransaction<T>(
  tenantId: number,
  fn: (tx: BizMateDb) => Promise<T>,
  userId?: number
): Promise<T> {
  if (!Number.isInteger(tenantId) || tenantId <= 0) {
    throw new Error('Invalid tenantId for tenant transaction');
  }
  if (global._pgliteClient) {
    return (db as PgliteDatabase<typeof schema>).transaction(async (tx) => {
      await tx.execute(
        `SELECT set_config('app.current_tenant_id', '${tenantId}', true), set_config('app.current_user_id', '${userId ?? 0}', true)`
      );
      return fn(tx as unknown as BizMateDb);
    });
  }
  return (db as NodePgDatabase<typeof schema>).transaction(async (tx) => {
    await tx.execute(
      `SELECT set_config('app.current_tenant_id', '${tenantId}', true), set_config('app.current_user_id', '${userId ?? 0}', true)`
    );
    return fn(tx as unknown as BizMateDb);
  });
}

export async function resetEmbeddedDatabaseForTests(): Promise<void> {
  if (env.NODE_ENV !== 'test') {
    throw new Error('resetEmbeddedDatabaseForTests can only run when NODE_ENV=test');
  }
  if (global._pgliteClient) {
    await global._pgliteClient.close();
  }
  global._pgliteClient = new PGlite();
  global._bizmateDb = drizzlePglite(global._pgliteClient, { schema });
}
