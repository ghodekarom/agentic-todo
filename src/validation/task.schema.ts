import { z } from 'zod';

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUS_FILTERS = ['all', 'pending', 'completed'] as const;
export type TaskStatusFilter = (typeof TASK_STATUS_FILTERS)[number];

export const TASK_SORT_FIELDS = ['dueDate', 'priority', 'createdAt'] as const;
export type TaskSortField = (typeof TASK_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

const isoDateTimeSchema = z
  .string()
  .datetime({ offset: true, message: 'Invalid ISO 8601 date' })
  .describe('ISO 8601 timestamp with timezone offset, e.g. 2026-12-16T17:00:00+05:30 or ...Z');

export const taskIdParamSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID').describe('The UUID of the task'),
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters')
    .describe('Short task title (1 to 200 characters)'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must be at most 2000 characters')
    .nullable()
    .optional()
    .describe('Optional detailed notes for the task (max 2000 characters)'),
  dueDate: isoDateTimeSchema
    .nullable()
    .optional()
    .describe('Optional due date/time in ISO 8601 format with offset'),
  priority: z
    .enum(TASK_PRIORITIES)
    .default('MEDIUM')
    .describe('Task priority: LOW, MEDIUM, or HIGH (default MEDIUM)'),
});

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Title cannot be empty')
      .max(200, 'Title must be at most 200 characters')
      .optional()
      .describe('Updated task title'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description must be at most 2000 characters')
      .nullable()
      .optional()
      .describe('Updated notes; pass null to clear'),
    dueDate: isoDateTimeSchema
      .nullable()
      .optional()
      .describe('Updated due date/time in ISO 8601 format; pass null to clear'),
    priority: z.enum(TASK_PRIORITIES).optional().describe('Updated priority: LOW, MEDIUM, or HIGH'),
    completed: z.boolean().optional().describe('Completion state'),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateTaskToolSchema = z
  .object({
    id: z.string().uuid('Task id must be a valid UUID').describe('The UUID of the task to update'),
    title: z
      .string()
      .trim()
      .min(1, 'Title cannot be empty')
      .max(200, 'Title must be at most 200 characters')
      .optional()
      .describe('New task title'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description must be at most 2000 characters')
      .nullable()
      .optional()
      .describe('New description; pass null to clear'),
    dueDate: isoDateTimeSchema
      .nullable()
      .optional()
      .describe('New ISO 8601 due date with offset; pass null to clear'),
    priority: z.enum(TASK_PRIORITIES).optional().describe('New priority: LOW, MEDIUM, or HIGH'),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.dueDate !== undefined ||
      data.priority !== undefined,
    {
      message: 'At least one field to update must be provided',
    },
  );

export const listTasksQuerySchema = z.object({
  status: z.enum(TASK_STATUS_FILTERS).default('all'),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueBefore: isoDateTimeSchema.optional(),
  dueAfter: isoDateTimeSchema.optional(),
  q: z.string().trim().max(200, 'Search query must be at most 200 characters').optional(),
  sortBy: z.enum(TASK_SORT_FIELDS).default('createdAt'),
  sortOrder: z.enum(SORT_ORDERS).default('desc'),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const getAllTasksToolSchema = z.object({
  status: z
    .enum(TASK_STATUS_FILTERS)
    .default('all')
    .describe('Filter by completion status: all, pending, or completed'),
  priority: z.enum(TASK_PRIORITIES).optional().describe('Optional filter by priority'),
  dueBefore: isoDateTimeSchema
    .optional()
    .describe('Return tasks due on or before this ISO 8601 timestamp'),
  dueAfter: isoDateTimeSchema
    .optional()
    .describe('Return tasks due on or after this ISO 8601 timestamp'),
  search: z
    .string()
    .trim()
    .max(200, 'Search query must be at most 200 characters')
    .optional()
    .describe('Substring search in task title and description'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe('Maximum number of tasks to return (1-200)'),
});

export const getPendingTasksToolSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe('Optional maximum number of pending tasks to return (1-200)'),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

export interface TaskDTO {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  completed: boolean;
  dueDate: string | null;
  priority: TaskPriority;
  createdAt: string;
  updatedAt: string;
}
