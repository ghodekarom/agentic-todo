import { afterAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { checkDbConnection, closeDbPool, getDb } from '@/db/client';

describe('Phase 0 integration smoke tests (todoagent_test)', () => {
  afterAll(async () => {
    await closeDbPool();
  });

  it('connects to todoagent_test database', async () => {
    const connected = await checkDbConnection();
    expect(connected).toBe(true);

    const db = getDb();
    const res = await db.execute<{ db: string }>(sql`SELECT current_database() AS db`);
    expect(res.rows[0]?.db).toBe('todoagent_test');
  });

  it('has tasks table migrated in todoagent_test', async () => {
    const db = getDb();
    const res = await db.execute<{ exists: string | null }>(
      sql`SELECT to_regclass('public.tasks')::text AS exists`,
    );
    expect(res.rows[0]?.exists).toBe('tasks');
  });
});
