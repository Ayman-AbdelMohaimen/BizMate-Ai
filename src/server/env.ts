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
const hasExternalPostgres = Boolean(
  raw.DATABASE_URL.trim() || (raw.SQL_HOST.trim() && raw.SQL_USER.trim() && raw.SQL_DB_NAME.trim())
);
const isVercel = Boolean(process.env.VERCEL);

const missingProductionEnv: string[] = [];
if (raw.NODE_ENV === 'production' || isVercel) {
  if (!hasExternalPostgres) {
    missingProductionEnv.push('DATABASE_URL');
  }
  if (raw.AUTH_SESSION_SECRET.length < 32) {
    missingProductionEnv.push('AUTH_SESSION_SECRET');
  }
  if (raw.WEBHOOK_SIGNING_SALT.length < 32) {
    missingProductionEnv.push('WEBHOOK_SIGNING_SALT');
  }
}

// Deterministic fallback only when explicit secret is absent so module load never crashes serverless boot
const fallbackSession = crypto
  .createHash('sha256')
  .update(`bizmate-fallback-session:${process.cwd()}`)
  .digest('hex');

const fallbackWebhook = crypto
  .createHash('sha256')
  .update(`bizmate-fallback-webhook:${process.cwd()}`)
  .digest('hex');

if (raw.NODE_ENV !== 'test' && missingProductionEnv.length > 0) {
  console.warn(
    `[env] Missing recommended production env vars: ${missingProductionEnv.join(', ')}`
  );
}

export const env = {
  ...raw,
  AUTH_SESSION_SECRET: raw.AUTH_SESSION_SECRET || fallbackSession,
  WEBHOOK_SIGNING_SALT: raw.WEBHOOK_SIGNING_SALT || fallbackWebhook,
  hasExternalPostgres,
  isVercel,
  missingProductionEnv,
  hasGeminiKey: Boolean(raw.GEMINI_API_KEY.trim()),
};
