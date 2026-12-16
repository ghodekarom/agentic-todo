import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { taskIdParamSchema } from '@/validation/task.schema';

export function makeGetTaskByIdTool(ctx: AgentContext) {
  return tool({
    description:
      'Fetch full details of a single task by its UUID. Use when you already know the exact task id and need its complete fields.',
    inputSchema: taskIdParamSchema,
    execute: async (rawInput) => {
      const parsed = taskIdParamSchema.safeParse(rawInput);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid task id');
      }

      try {
        const task = await taskService.getById(ctx.userId, parsed.data.id);
        return ok(task);
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
