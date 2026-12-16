import { and, asc, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { tasks } from '@/db/schema';
import type {
  TaskPriority,
  TaskSortField,
  SortOrder,
  TaskStatusFilter,
} from '@/validation/task.schema';

export interface TaskRecord {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  completed: boolean;
  dueDate: Date | null;
  priority: TaskPriority;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateTaskRepoInput {
  userId: string;
  title: string;
  description: string | null;
  dueDate: Date | null;
  priority: TaskPriority;
}

export interface ListTasksRepoFilters {
  status: TaskStatusFilter;
  priority?: TaskPriority;
  dueBefore?: Date;
  dueAfter?: Date;
  q?: string;
  sortBy: TaskSortField;
  sortOrder: SortOrder;
  limit?: number;
}

export interface UpdateTaskRepoInput {
  title?: string;
  description?: string | null;
  dueDate?: Date | null;
  priority?: TaskPriority;
  completed?: boolean;
  updatedAt: Date;
}

function escapeLikePattern(term: string): string {
  return term.replace(/[%_\\]/g, '\\$&');
}

function buildOrderBy(sortBy: TaskSortField, sortOrder: SortOrder): SQL[] {
  const dir = sortOrder === 'asc' ? asc : desc;

  if (sortBy === 'priority') {
    const priorityRank = sql<number>`CASE ${tasks.priority} WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`;
    return [sortOrder === 'asc' ? asc(priorityRank) : desc(priorityRank), desc(tasks.createdAt)];
  }

  if (sortBy === 'dueDate') {
    const dueOrder =
      sortOrder === 'asc'
        ? sql`${tasks.dueDate} ASC NULLS LAST`
        : sql`${tasks.dueDate} DESC NULLS LAST`;
    return [dueOrder, desc(tasks.createdAt)];
  }

  return [dir(tasks.createdAt), dir(tasks.id)];
}

export const taskRepository = {
  async create(input: CreateTaskRepoInput): Promise<TaskRecord> {
    const db = getDb();
    const [row] = await db
      .insert(tasks)
      .values({
        userId: input.userId,
        title: input.title,
        description: input.description,
        dueDate: input.dueDate,
        priority: input.priority,
      })
      .returning();

    if (!row) {
      throw new Error('Failed to insert task row');
    }
    return row;
  },

  async findAll(userId: string, filters: ListTasksRepoFilters): Promise<TaskRecord[]> {
    const db = getDb();
    const conditions: SQL[] = [eq(tasks.userId, userId)];

    if (filters.status === 'pending') {
      conditions.push(eq(tasks.completed, false));
    } else if (filters.status === 'completed') {
      conditions.push(eq(tasks.completed, true));
    }

    if (filters.priority) {
      conditions.push(eq(tasks.priority, filters.priority));
    }

    if (filters.dueBefore) {
      conditions.push(lte(tasks.dueDate, filters.dueBefore));
    }

    if (filters.dueAfter) {
      conditions.push(gte(tasks.dueDate, filters.dueAfter));
    }

    if (filters.q) {
      const pattern = `%${escapeLikePattern(filters.q)}%`;
      const searchCond = or(ilike(tasks.title, pattern), ilike(tasks.description, pattern));
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const baseQuery = db
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(...buildOrderBy(filters.sortBy, filters.sortOrder));

    if (filters.limit !== undefined) {
      return baseQuery.limit(filters.limit);
    }

    return baseQuery;
  },

  async findById(userId: string, id: string): Promise<TaskRecord | null> {
    const db = getDb();
    const [row] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .limit(1);

    return row ?? null;
  },

  async update(userId: string, id: string, patch: UpdateTaskRepoInput): Promise<TaskRecord | null> {
    const db = getDb();
    const [row] = await db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning();

    return row ?? null;
  },

  async delete(userId: string, id: string): Promise<boolean> {
    const db = getDb();
    const deleted = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning({ id: tasks.id });

    return deleted.length > 0;
  },
};
