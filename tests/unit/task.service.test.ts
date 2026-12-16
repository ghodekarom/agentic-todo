import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '@/lib/errors';
import { taskRepository, type TaskRecord } from '@/repositories/task.repository';
import { taskService } from '@/services/task.service';

function makeRecord(overrides: Partial<TaskRecord> = {}): TaskRecord {
  const now = new Date('2026-12-15T10:00:00.000Z');
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    userId: 'user-a',
    title: 'Write tests',
    description: null,
    completed: false,
    dueDate: null,
    priority: 'MEDIUM',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('taskService unit tests (FR-TASK-001 to FR-TASK-007, FR-TASK-010)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a task scoped to userId and serializes dates (FR-TASK-001)', async () => {
    const record = makeRecord({ title: 'Buy milk', priority: 'HIGH' });
    const spy = vi.spyOn(taskRepository, 'create').mockResolvedValue(record);

    const dto = await taskService.create('user-a', {
      title: 'Buy milk',
      description: null,
      dueDate: null,
      priority: 'HIGH',
    });

    expect(spy).toHaveBeenCalledWith({
      userId: 'user-a',
      title: 'Buy milk',
      description: null,
      dueDate: null,
      priority: 'HIGH',
    });
    expect(dto.id).toBe(record.id);
    expect(dto.createdAt).toBe('2026-12-15T10:00:00.000Z');
  });

  it('lists tasks with converted date filters (FR-TASK-002)', async () => {
    const spy = vi.spyOn(taskRepository, 'findAll').mockResolvedValue([makeRecord()]);

    const result = await taskService.list('user-a', {
      status: 'pending',
      priority: 'HIGH',
      dueBefore: '2026-12-20T00:00:00.000Z',
      q: 'tests',
      sortBy: 'dueDate',
      sortOrder: 'asc',
      limit: 5,
    });

    expect(spy).toHaveBeenCalledWith('user-a', {
      status: 'pending',
      priority: 'HIGH',
      dueBefore: new Date('2026-12-20T00:00:00.000Z'),
      dueAfter: undefined,
      q: 'tests',
      sortBy: 'dueDate',
      sortOrder: 'asc',
      limit: 5,
    });
    expect(result).toHaveLength(1);
  });

  it('throws NotFoundError when getById finds no matching record (FR-TASK-003)', async () => {
    vi.spyOn(taskRepository, 'findById').mockResolvedValue(null);

    await expect(taskService.getById('user-a', 'missing-id')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('updates partial fields and throws NotFoundError when missing (FR-TASK-004)', async () => {
    const updatedRecord = makeRecord({ title: 'Updated', dueDate: null });
    const updateSpy = vi.spyOn(taskRepository, 'update').mockResolvedValue(updatedRecord);

    const dto = await taskService.update('user-a', updatedRecord.id, {
      title: 'Updated',
      dueDate: null,
    });
    expect(dto.title).toBe('Updated');
    expect(updateSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(taskRepository, 'update').mockResolvedValue(null);
    await expect(
      taskService.update('user-b', updatedRecord.id, { title: 'Nope' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes task or throws NotFoundError (FR-TASK-005)', async () => {
    vi.spyOn(taskRepository, 'delete').mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(taskService.delete('user-a', 'task-1')).resolves.toBeUndefined();
    await expect(taskService.delete('user-b', 'task-1')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('completes a task idempotently (FR-TASK-006)', async () => {
    const completed = makeRecord({ completed: true });
    vi.spyOn(taskRepository, 'findById').mockResolvedValue(completed);
    const updateSpy = vi.spyOn(taskRepository, 'update');

    const res = await taskService.complete('user-a', completed.id);
    expect(res.completed).toBe(true);
    expect(updateSpy).not.toHaveBeenCalled();

    const pending = makeRecord({ completed: false });
    vi.spyOn(taskRepository, 'findById').mockResolvedValue(pending);
    updateSpy.mockResolvedValue(completed);

    const res2 = await taskService.complete('user-a', pending.id);
    expect(res2.completed).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('gets pending tasks sorted by dueDate ascending (FR-TASK-007)', async () => {
    const spy = vi.spyOn(taskRepository, 'findAll').mockResolvedValue([makeRecord()]);

    const rows = await taskService.getPending('user-a', 10);
    expect(spy).toHaveBeenCalledWith('user-a', {
      status: 'pending',
      sortBy: 'dueDate',
      sortOrder: 'asc',
      limit: 10,
    });
    expect(rows).toHaveLength(1);
  });
});
