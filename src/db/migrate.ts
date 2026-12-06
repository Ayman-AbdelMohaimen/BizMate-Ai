import fs from 'fs';
import path from 'path';
import { executeRawSql, queryRawSql } from './index.ts';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'drizzle');

/**
 * Applies version-controlled SQL migrations in `drizzle/` idempotently via `schema_migrations`.
 */
export async function runMigrations(): Promise<{ applied: string[] }> {
  await executeRawSql(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRows = await queryRawSql<{ filename: string }>(
    'SELECT filename FROM schema_migrations ORDER BY filename ASC'
  );
  const alreadyApplied = new Set(appliedRows.map((r) => r.filename));

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return { applied: [] };
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (alreadyApplied.has(file)) continue;
    const sqlText = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    await executeRawSql(sqlText);
    const escaped = file.replace(/'/g, "''");
    await executeRawSql(
      `INSERT INTO schema_migrations (filename) VALUES ('${escaped}') ON CONFLICT DO NOTHING;`
    );
    newlyApplied.push(file);
  }

  return { applied: newlyApplied };
}

// Allow standalone CLI execution via `npm run db:migrate`
const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('migrate.ts');

if (isDirectCli) {
  runMigrations()
    .then(({ applied }) => {
      console.log(
        applied.length > 0
          ? `Applied migrations: ${applied.join(', ')}`
          : 'Database schema is already up to date.'
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
