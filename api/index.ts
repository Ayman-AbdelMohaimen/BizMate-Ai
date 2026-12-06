import type { IncomingMessage, ServerResponse } from 'http';
import { app, ensureMigrations } from '../server.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ensureMigrations();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
