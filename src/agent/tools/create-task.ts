import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { createTaskSchema } from '@/validation/task.schema';

export function makeCreateTaskTool(ctx: AgentContext) {
  return tool({
    description:
      'Create a new TODO task for the user. Use when the user asks to add, remember, schedule, or create a task. Convert relative dates like "tomorrow 5pm" to an ISO 8601 timestamp with timezone offset using the current date and timezone from the system prompt.',
    inputSchema: createTaskSchema,
    execute: async (rawInput) => {
      const parsed = createTaskSchema.safeParse(rawInput);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid task input');
      }

      try {
        const task = await taskService.create(ctx.userId, parsed.data);
        return ok(task);
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
