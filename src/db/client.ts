import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getServerEnv } from '@/lib/env';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
};

function getDatabaseUrl(): string {
  const env = getServerEnv();
  if (env.NODE_ENV === 'test' && env.DATABASE_URL_TEST) {
    return env.DATABASE_URL_TEST;
  }
  return env.DATABASE_URL;
}

export function getPool(): Pool {
  if (!globalForDb.pgPool) {
    globalForDb.pgPool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10,
    });
  }
  return globalForDb.pgPool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  return drizzle(getPool(), { schema });
}

export async function checkDbConnection(): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query('SELECT 1 AS ok');
  return result.rows.length > 0;
}

export async function closeDbPool(): Promise<void> {
  if (globalForDb.pgPool) {
    await globalForDb.pgPool.end();
    globalForDb.pgPool = undefined;
  }
}
