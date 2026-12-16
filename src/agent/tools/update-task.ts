import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { taskService } from '@/services/task.service';
import { updateTaskToolSchema } from '@/validation/task.schema';

export function makeUpdateTaskTool(ctx: AgentContext) {
  return tool({
    description:
      'Partially update an existing task by UUID (title, description, dueDate, or priority). At least one field to update must be provided. Pass dueDate: null to clear a due date. If you do not know the UUID, call getAllTasks with search first.',
    inputSchema: updateTaskToolSchema,
    execute: async (rawInput) => {
      const parsed = updateTaskToolSchema.safeParse(rawInput);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid update input');
      }

      try {
        const { id, ...patch } = parsed.data;
        const updated = await taskService.update(ctx.userId, id, patch);
        return ok(updated);
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
