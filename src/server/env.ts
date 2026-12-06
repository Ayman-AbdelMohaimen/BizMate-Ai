import crypto from 'crypto';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().optional().default(''),
  SQL_HOST: z.string().optional().default(''),
  SQL_PORT: z.coerce.number().int().default(5432),
  SQL_USER: z.string().optional().default(''),
  SQL_PASSWORD: z.string().optional().default(''),
  SQL_DB_NAME: z.string().optional().default(''),
  PGLITE_DIR: z.string().default('./.local/pgdata'),
  AUTH_SESSION_SECRET: z.string().optional().default(''),
  WEBHOOK_SIGNING_SALT: z.string().optional().default(''),
  SUPABASE_JWT_SECRET: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  BIZMATE_AI_MODEL: z.string().default('gemini-2.5-flash'),
  WHATSAPP_VERIFY_TOKEN: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed');
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  if (!raw.DATABASE_URL && (!raw.SQL_HOST || !raw.SQL_USER || !raw.SQL_DB_NAME)) {
    throw new Error('Production requires DATABASE_URL or SQL_HOST/SQL_USER/SQL_DB_NAME');
  }
  if (raw.AUTH_SESSION_SECRET.length < 32) {
    throw new Error('Production requires AUTH_SESSION_SECRET (>= 32 characters)');
  }
  if (raw.WEBHOOK_SIGNING_SALT.length < 32) {
    throw new Error('Production requires WEBHOOK_SIGNING_SALT (>= 32 characters)');
  }
}

// Ephemeral dev-only secrets when unset so dev/test runs remain deterministic within process
const devFallbackSession = crypto
  .createHash('sha256')
  .update(`bizmate-dev-session:${process.cwd()}`)
  .digest('hex');

const devFallbackWebhook = crypto
  .createHash('sha256')
  .update(`bizmate-dev-webhook:${process.cwd()}`)
  .digest('hex');

if (raw.NODE_ENV !== 'test') {
  if (!raw.AUTH_SESSION_SECRET) {
    console.warn('[env] AUTH_SESSION_SECRET not set — using deterministic development fallback.');
  }
  if (!raw.WEBHOOK_SIGNING_SALT) {
    console.warn('[env] WEBHOOK_SIGNING_SALT not set — using deterministic development fallback.');
  }
}

export const env = {
  ...raw,
  AUTH_SESSION_SECRET: raw.AUTH_SESSION_SECRET || devFallbackSession,
  WEBHOOK_SIGNING_SALT: raw.WEBHOOK_SIGNING_SALT || devFallbackWebhook,
  hasExternalPostgres: Boolean(raw.DATABASE_URL || (raw.SQL_HOST && raw.SQL_USER && raw.SQL_DB_NAME)),
  hasGeminiKey: Boolean(raw.GEMINI_API_KEY.trim()),
};
