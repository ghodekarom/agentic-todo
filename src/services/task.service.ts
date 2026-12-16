import { NotFoundError } from '@/lib/errors';
import { taskRepository, type TaskRecord } from '@/repositories/task.repository';
import type {
  CreateTaskInput,
  ListTasksQuery,
  TaskDTO,
  UpdateTaskInput,
} from '@/validation/task.schema';

function toTaskDTO(record: TaskRecord): TaskDTO {
  return {
    id: record.id,
    userId: record.userId,
    title: record.title,
    description: record.description,
    completed: record.completed,
    dueDate: record.dueDate ? record.dueDate.toISOString() : null,
    priority: record.priority,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export const taskService = {
  async create(userId: string, input: CreateTaskInput): Promise<TaskDTO> {
    const normalizedDescription =
      input.description === undefined || input.description === '' ? null : input.description;
    const created = await taskRepository.create({
      userId,
      title: input.title,
      description: normalizedDescription,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      priority: input.priority ?? 'MEDIUM',
    });
    return toTaskDTO(created);
  },

  async list(userId: string, query: ListTasksQuery): Promise<TaskDTO[]> {
    const normalizedSearch = query.q === '' ? undefined : query.q;
    const rows = await taskRepository.findAll(userId, {
      status: query.status,
      priority: query.priority,
      dueBefore: query.dueBefore ? new Date(query.dueBefore) : undefined,
      dueAfter: query.dueAfter ? new Date(query.dueAfter) : undefined,
      q: normalizedSearch,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      limit: query.limit,
    });
    return rows.map(toTaskDTO);
  },

  async getById(userId: string, id: string): Promise<TaskDTO> {
    const found = await taskRepository.findById(userId, id);
    if (!found) {
      throw new NotFoundError('Task not found');
    }
    return toTaskDTO(found);
  },

  async update(userId: string, id: string, input: UpdateTaskInput): Promise<TaskDTO> {
    const updated = await taskRepository.update(userId, id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description === '' ? null : input.description }
        : {}),
      ...(input.dueDate !== undefined
        ? { dueDate: input.dueDate === null ? null : new Date(input.dueDate) }
        : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.completed !== undefined ? { completed: input.completed } : {}),
      updatedAt: new Date(),
    });

    if (!updated) {
      throw new NotFoundError('Task not found');
    }
    return toTaskDTO(updated);
  },

  async delete(userId: string, id: string): Promise<void> {
    const deleted = await taskRepository.delete(userId, id);
    if (!deleted) {
      throw new NotFoundError('Task not found');
    }
  },

  async complete(userId: string, id: string): Promise<TaskDTO> {
    const existing = await taskRepository.findById(userId, id);
    if (!existing) {
      throw new NotFoundError('Task not found');
    }
    if (existing.completed) {
      return toTaskDTO(existing);
    }

    const updated = await taskRepository.update(userId, id, {
      completed: true,
      updatedAt: new Date(),
    });
    if (!updated) {
      throw new NotFoundError('Task not found');
    }
    return toTaskDTO(updated);
  },

  async getPending(userId: string, limit?: number): Promise<TaskDTO[]> {
    const rows = await taskRepository.findAll(userId, {
      status: 'pending',
      sortBy: 'dueDate',
      sortOrder: 'asc',
      limit,
    });
    return rows.map(toTaskDTO);
  },
};
