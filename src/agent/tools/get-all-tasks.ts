import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { getAllTasksToolSchema, listTasksQuerySchema } from '@/validation/task.schema';

export function makeGetAllTasksTool(ctx: AgentContext) {
  return tool({
    description:
      'List or search tasks with optional filters (status, priority, dueBefore, dueAfter, search, limit). Use this first to look up a task by name/keyword and obtain its UUID before calling updateTask, completeTask, or deleteTask.',
    inputSchema: getAllTasksToolSchema,
    execute: async (rawInput) => {
      const parsed = getAllTasksToolSchema.safeParse(rawInput ?? {});
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid filter input');
      }

      try {
        const query = listTasksQuerySchema.parse({
          status: parsed.data.status,
          priority: parsed.data.priority,
          dueBefore: parsed.data.dueBefore,
          dueAfter: parsed.data.dueAfter,
          q: parsed.data.search,
          limit: parsed.data.limit,
        });
        const tasks = await taskService.list(ctx.userId, query);
        return ok({ tasks, count: tasks.length });
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
