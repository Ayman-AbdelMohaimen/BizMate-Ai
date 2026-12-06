import fs from 'fs';
import path from 'path';
import type { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { env } from '../server/env.ts';

export type BizMateDb =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Database is not configured. Set DATABASE_URL (Supabase or PostgreSQL) in Environment Variables.'
    );
    this.name = 'DatabaseNotConfiguredError';
  }
}

declare global {
  var _postgresPool: Pool | undefined;
  var _pgliteClient: PGlite | undefined;
  var _bizmateDb: BizMateDb | undefined;
}

function initPostgresSync(): NodePgDatabase<typeof schema> {
  const isLocalHost =
    env.DATABASE_URL.includes('localhost') ||
    env.DATABASE_URL.includes('127.0.0.1') ||
    env.SQL_HOST === 'localhost' ||
    env.SQL_HOST === '127.0.0.1';
  const poolMax = env.isVercel ? 5 : 10;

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
  return global._bizmateDb as NodePgDatabase<typeof schema>;
}

export async function ensureDbReady(): Promise<BizMateDb> {
  if (global._bizmateDb) {
    return global._bizmateDb;
  }

  if (env.hasExternalPostgres) {
    return initPostgresSync();
  }

  if (env.isVercel) {
    throw new DatabaseNotConfiguredError();
  }

  // Lazy-load embedded PostgreSQL (PGlite) only in local dev/test so Vercel never bundles WASM
  const pglitePkg = '@electric-sql/' + 'pglite';
  const drizzlePglitePkg = 'drizzle-orm/' + 'pglite';
  const [{ PGlite: PGliteCtor }, { drizzle: drizzlePglite }] = await Promise.all([
    import(/* @vite-ignore */ pglitePkg) as Promise<{ PGlite: typeof PGlite }>,
    import(/* @vite-ignore */ drizzlePglitePkg) as Promise<{ drizzle: (c: PGlite, o: { schema: typeof schema }) => PgliteDatabase<typeof schema> }>,
  ]);

  const dataDir =
    env.NODE_ENV === 'test' ? undefined : path.resolve(process.cwd(), env.PGLITE_DIR);
  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const client = global._pgliteClient ?? new PGliteCtor(dataDir);
  global._pgliteClient = client;
  global._bizmateDb = drizzlePglite(client, { schema });
  return global._bizmateDb;
}

if (env.hasExternalPostgres) {
  initPostgresSync();
}

export const db: BizMateDb = new Proxy({} as BizMateDb, {
  get(_target, prop, receiver) {
    if (!global._bizmateDb) {
      if (env.hasExternalPostgres) {
        initPostgresSync();
      } else if (env.isVercel) {
        throw new DatabaseNotConfiguredError();
      } else {
        throw new Error('Embedded database not initialized yet. Call ensureDbReady() first.');
      }
    }
    const active = global._bizmateDb as unknown as Record<PropertyKey, unknown>;
    const value = Reflect.get(active, prop, receiver);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});

export const dbMode: 'postgres' | 'pglite' = env.hasExternalPostgres ? 'postgres' : 'pglite';

export async function executeRawSql(sqlText: string): Promise<void> {
  await ensureDbReady();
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
  await ensureDbReady();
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

export async function withTenantTransaction<T>(
  tenantId: number,
  fn: (tx: BizMateDb) => Promise<T>,
  userId?: number
): Promise<T> {
  if (!Number.isInteger(tenantId) || tenantId <= 0) {
    throw new Error('Invalid tenantId for tenant transaction');
  }
  const activeDb = await ensureDbReady();
  if (global._pgliteClient) {
    return (activeDb as PgliteDatabase<typeof schema>).transaction(async (tx) => {
      await tx.execute(
        `SELECT set_config('app.current_tenant_id', '${tenantId}', true), set_config('app.current_user_id', '${userId ?? 0}', true)`
      );
      return fn(tx as unknown as BizMateDb);
    });
  }
  return (activeDb as NodePgDatabase<typeof schema>).transaction(async (tx) => {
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
  const pglitePkg = '@electric-sql/' + 'pglite';
  const drizzlePglitePkg = 'drizzle-orm/' + 'pglite';
  const [{ PGlite: PGliteCtor }, { drizzle: drizzlePglite }] = await Promise.all([
    import(/* @vite-ignore */ pglitePkg) as Promise<{ PGlite: typeof PGlite }>,
    import(/* @vite-ignore */ drizzlePglitePkg) as Promise<{ drizzle: (c: PGlite, o: { schema: typeof schema }) => PgliteDatabase<typeof schema> }>,
  ]);
  global._pgliteClient = new PGliteCtor();
  global._bizmateDb = drizzlePglite(global._pgliteClient, { schema });
}
