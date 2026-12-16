import { tool } from 'ai';
import type { AgentContext } from '@/agent/context';
import { fail, ok, wrapToolError } from '@/agent/result';
import { confirmationService } from '@/services/confirmation.service';
import { taskIdParamSchema } from '@/validation/task.schema';

export function makeDeleteTaskTool(ctx: AgentContext) {
  return tool({
    description:
      'Request deletion of a task by UUID. This NEVER deletes the task directly; it creates a single-use pending confirmation action and returns confirmation_required so the user can Confirm or Cancel.',
    inputSchema: taskIdParamSchema,
    execute: async (rawInput) => {
      const parsed = taskIdParamSchema.safeParse(rawInput);
      if (!parsed.success) {
        return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid task id');
      }

      try {
        const pending = await confirmationService.createDeleteTaskConfirmation({
          userId: ctx.userId,
          conversationId: ctx.conversationId,
          taskId: parsed.data.id,
          now: ctx.now,
        });

        return ok({
          ...pending,
          message: `Confirmation required to delete "${pending.title}". Ask the user to click Confirm or Cancel in the confirmation card.`,
        });
      } catch (error) {
        return wrapToolError(error);
      }
    },
  });
}
