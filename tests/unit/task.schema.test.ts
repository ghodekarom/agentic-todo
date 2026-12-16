import { describe, expect, it } from 'vitest';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  updateTaskSchema,
} from '@/validation/task.schema';

describe('Task validation schemas (FR-TASK-001, FR-TASK-002, FR-TASK-004, FR-TASK-008)', () => {
  it('validates createTaskSchema defaults and constraints', () => {
    const valid = createTaskSchema.parse({ title: '  Buy milk  ' });
    expect(valid).toEqual({
      title: 'Buy milk',
      priority: 'MEDIUM',
    });

    const withEmptyDesc = createTaskSchema.parse({ title: 'Buy milk', description: '   ' });
    expect(withEmptyDesc.description).toBe('');

    expect(createTaskSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'a'.repeat(201) }).success).toBe(false);
    expect(
      createTaskSchema.safeParse({ title: 'Valid', description: 'b'.repeat(2001) }).success,
    ).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', dueDate: 'not-a-date' }).success).toBe(
      false,
    );
  });

  it('rejects empty updateTaskSchema payload and accepts partial updates (FR-TASK-004)', () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);

    const partial = updateTaskSchema.parse({
      priority: 'HIGH',
      dueDate: null,
    });
    expect(partial).toEqual({ priority: 'HIGH', dueDate: null });
  });

  it('parses listTasksQuerySchema defaults and filters', () => {
    const defaults = listTasksQuerySchema.parse({});
    expect(defaults).toEqual({
      status: 'all',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });

    const custom = listTasksQuerySchema.parse({
      status: 'pending',
      priority: 'HIGH',
      q: '  milk ',
      limit: '10',
    });
    expect(custom.status).toBe('pending');
    expect(custom.priority).toBe('HIGH');
    expect(custom.q).toBe('milk');
    expect(custom.limit).toBe(10);
  });

  it('validates UUID taskIdParamSchema', () => {
    expect(taskIdParamSchema.safeParse({ id: 'invalid-uuid' }).success).toBe(false);
    expect(
      taskIdParamSchema.safeParse({ id: '550e8400-e29b-41d4-a716-446655440000' }).success,
    ).toBe(true);
  });
});
