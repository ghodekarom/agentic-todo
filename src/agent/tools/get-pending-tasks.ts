import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { getPendingTasksToolSchema } from '@/validation/task.schema';

export function makeGetPendingTasksTool(ctx: AgentContext) {
  return tool({
    description:
      'List incomplete (pending) tasks ordered by earliest due date first. Use when the user asks what is pending, due next, or remaining.',
    inputSchema: getPendingTasksToolSchema,
    execute: async (rawInput) => {
      const parsed = getPendingTasksToolSchema.safeParse(rawInput ?? {});
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid limit');
      }

      try {
        const tasks = await taskService.getPending(ctx.userId, parsed.data.limit);
        return ok({ tasks, count: tasks.length });
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
