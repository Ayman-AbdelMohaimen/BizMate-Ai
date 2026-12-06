import type { IncomingMessage, ServerResponse } from 'http';
import { app, ensureMigrations } from '../server.ts';
import { DatabaseNotConfiguredError, ensureDbReady } from '../src/db/index.ts';
import { env } from '../src/server/env.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (req.url?.startsWith('/api/auth/providers') && !env.hasExternalPostgres && env.isVercel) {
      return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
    }
    await ensureDbReady();
    await ensureMigrations();
    return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          status: 'misconfigured',
          error: err.message,
          missingEnv: env.missingProductionEnv,
        })
      );
      return;
    }
    console.error('Serverless bootstrap error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Internal server initialization error' }));
  }
}
