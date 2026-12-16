import { NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as completeTaskRoute } from '@/app/api/tasks/[id]/complete/route';
import {
  DELETE as deleteTaskRoute,
  GET as getTaskByIdRoute,
  PATCH as patchTaskRoute,
} from '@/app/api/tasks/[id]/route';
import { GET as listTasksRoute, POST as createTaskRoute } from '@/app/api/tasks/route';
import { closeDbPool, getDb } from '@/db/client';
import { tasks } from '@/db/schema';
import { resetEnvCacheForTests } from '@/lib/env';
import { taskRepository } from '@/repositories/task.repository';

function makeJsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Tasks integration tests (todoagent_test)', () => {
  beforeEach(async () => {
    const db = getDb();
    const res = await db.execute<{ db: string }>(sql`SELECT current_database() AS db`);
    if (res.rows[0]?.db !== 'todoagent_test') {
      throw new Error(`Refusing to truncate non-test database: ${res.rows[0]?.db}`);
    }
    await db.delete(tasks);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  afterAll(async () => {
    await closeDbPool();
  });

  it('enforces user_id isolation across repository queries (FR-TASK-010)', async () => {
    const taskA = await taskRepository.create({
      userId: 'user-a',
      title: 'User A secret task',
      description: 'Private',
      dueDate: null,
      priority: 'HIGH',
    });
    await taskRepository.create({
      userId: 'user-b',
      title: 'User B task',
      description: null,
      dueDate: null,
      priority: 'LOW',
    });

    const userAList = await taskRepository.findAll('user-a', {
      status: 'all',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(userAList).toHaveLength(1);
    expect(userAList[0]?.id).toBe(taskA.id);

    expect(await taskRepository.findById('user-b', taskA.id)).toBeNull();
    expect(
      await taskRepository.update('user-b', taskA.id, { title: 'Hijack', updatedAt: new Date() }),
    ).toBeNull();
    expect(await taskRepository.delete('user-b', taskA.id)).toBe(false);
    expect(await taskRepository.findById('user-a', taskA.id)).not.toBeNull();
  });

  it('supports filtering, search, and sorting in repository (FR-TASK-002)', async () => {
    await taskRepository.create({
      userId: 'user-a',
      title: 'Pay electricity bill',
      description: 'Monthly utility',
      dueDate: new Date('2026-12-10T10:00:00.000Z'),
      priority: 'HIGH',
    });
    const milk = await taskRepository.create({
      userId: 'user-a',
      title: 'Buy milk',
      description: 'Groceries store',
      dueDate: new Date('2026-12-18T10:00:00.000Z'),
      priority: 'LOW',
    });
    await taskRepository.update('user-a', milk.id, {
      completed: true,
      updatedAt: new Date(),
    });

    const pendingHigh = await taskRepository.findAll('user-a', {
      status: 'pending',
      priority: 'HIGH',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(pendingHigh).toHaveLength(1);
    expect(pendingHigh[0]?.title).toBe('Pay electricity bill');

    const searched = await taskRepository.findAll('user-a', {
      status: 'all',
      q: 'groceries',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(searched).toHaveLength(1);
    expect(searched[0]?.id).toBe(milk.id);

    const byPriorityDesc = await taskRepository.findAll('user-a', {
      status: 'all',
      sortBy: 'priority',
      sortOrder: 'desc',
    });
    expect(byPriorityDesc.map((t) => t.priority)).toEqual(['HIGH', 'LOW']);
  });

  it('handles full REST CRUD + complete lifecycle and validation errors (FR-TASK-001 to FR-TASK-009)', async () => {
    vi.stubEnv('CURRENT_USER_ID', 'route-user-1');
    resetEnvCacheForTests();

    // 1. Create (FR-TASK-001)
    const createRes = await createTaskRoute(
      makeJsonRequest('http://localhost/api/tasks', 'POST', {
        title: 'Prepare presentation',
        description: 'Slides for Friday',
        priority: 'HIGH',
        dueDate: '2026-12-20T12:00:00.000Z',
      }),
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as { task: { id: string; completed: boolean } };
    const taskId = createdBody.task.id;
    expect(createdBody.task.completed).toBe(false);

    // 2. Invalid payload returns 400 VALIDATION_ERROR (FR-TASK-008, FR-TASK-009)
    const invalidRes = await createTaskRoute(
      makeJsonRequest('http://localhost/api/tasks', 'POST', { title: '' }),
    );
    expect(invalidRes.status).toBe(400);
    const invalidBody = (await invalidRes.json()) as { error: { code: string } };
    expect(invalidBody.error.code).toBe('VALIDATION_ERROR');

    // 3. List with filters (FR-TASK-002)
    const listRes = await listTasksRoute(
      new NextRequest('http://localhost/api/tasks?status=pending&priority=HIGH'),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { tasks: { id: string }[] };
    expect(listBody.tasks.map((t) => t.id)).toEqual([taskId]);

    // 4. Get by id (FR-TASK-003)
    const getRes = await getTaskByIdRoute(new NextRequest(`http://localhost/api/tasks/${taskId}`), {
      params: Promise.resolve({ id: taskId }),
    });
    expect(getRes.status).toBe(200);

    // 5. Partial PATCH + empty PATCH rejection (FR-TASK-004)
    const emptyPatchRes = await patchTaskRoute(
      makeJsonRequest(`http://localhost/api/tasks/${taskId}`, 'PATCH', {}),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(emptyPatchRes.status).toBe(400);

    const patchRes = await patchTaskRoute(
      makeJsonRequest(`http://localhost/api/tasks/${taskId}`, 'PATCH', {
        title: 'Prepare final slides',
        dueDate: null,
      }),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(patchRes.status).toBe(200);
    const patchedBody = (await patchRes.json()) as {
      task: { title: string; dueDate: string | null };
    };
    expect(patchedBody.task.title).toBe('Prepare final slides');
    expect(patchedBody.task.dueDate).toBeNull();

    // 6. Idempotent complete (FR-TASK-006)
    const complete1 = await completeTaskRoute(
      new NextRequest(`http://localhost/api/tasks/${taskId}/complete`, { method: 'POST' }),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(complete1.status).toBe(200);
    expect(((await complete1.json()) as { task: { completed: boolean } }).task.completed).toBe(
      true,
    );

    const complete2 = await completeTaskRoute(
      new NextRequest(`http://localhost/api/tasks/${taskId}/complete`, { method: 'POST' }),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(complete2.status).toBe(200);

    // 7. Cross-user isolation via route (FR-TASK-010)
    vi.stubEnv('CURRENT_USER_ID', 'route-user-2');
    resetEnvCacheForTests();
    const foreignGet = await getTaskByIdRoute(
      new NextRequest(`http://localhost/api/tasks/${taskId}`),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(foreignGet.status).toBe(404);
    expect(((await foreignGet.json()) as { error: { code: string } }).error.code).toBe('NOT_FOUND');

    // 8. Delete as owner (FR-TASK-005)
    vi.stubEnv('CURRENT_USER_ID', 'route-user-1');
    resetEnvCacheForTests();
    const deleteRes = await deleteTaskRoute(
      new NextRequest(`http://localhost/api/tasks/${taskId}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(deleteRes.status).toBe(204);

    const afterDeleteRes = await getTaskByIdRoute(
      new NextRequest(`http://localhost/api/tasks/${taskId}`),
      { params: Promise.resolve({ id: taskId }) },
    );
    expect(afterDeleteRes.status).toBe(404);
  });
});
