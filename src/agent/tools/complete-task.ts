import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { taskIdParamSchema } from '@/validation/task.schema';

export function makeCompleteTaskTool(ctx: AgentContext) {
  return tool({
    description:
      'Mark a task as completed by its UUID. If you only have the task title or description, call getAllTasks with search first to get the UUID.',
    inputSchema: taskIdParamSchema,
    execute: async (rawInput) => {
      const parsed = taskIdParamSchema.safeParse(rawInput);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid task id');
      }

      try {
        const task = await taskService.complete(ctx.userId, parsed.data.id);
        return ok(task);
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
