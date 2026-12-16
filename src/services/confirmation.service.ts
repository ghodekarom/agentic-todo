import { getServerEnv } from '@/lib/env';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { confirmationRepository } from '@/repositories/confirmation.repository';
import { taskService } from '@/services/task.service';
import type { ConfirmationResolutionDTO } from '@/validation/confirmation.schema';

export interface CreateDeleteConfirmationResult {
  status: 'confirmation_required';
  confirmationId: string;
  actionType: 'DELETE_TASK';
  taskId: string;
  title: string;
  summary: string;
  expiresAt: string;
}

export const confirmationService = {
  async createDeleteTaskConfirmation(params: {
    userId: string;
    conversationId?: string;
    taskId: string;
    now?: Date;
  }): Promise<CreateDeleteConfirmationResult> {
    const task = await taskService.getById(params.userId, params.taskId);
    const ttlMinutes = getServerEnv().CONFIRMATION_TTL_MINUTES;
    const now = params.now ?? new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

    const record = await confirmationRepository.create({
      userId: params.userId,
      conversationId: params.conversationId ?? null,
      actionType: 'DELETE_TASK',
      payload: {
        taskId: task.id,
        title: task.title,
      },
      expiresAt,
    });

    return {
      status: 'confirmation_required',
      confirmationId: record.id,
      actionType: 'DELETE_TASK',
      taskId: task.id,
      title: task.title,
      summary: `Delete "${task.title}"`,
      expiresAt: record.expiresAt.toISOString(),
    };
  },

  async confirm(
    userId: string,
    confirmationId: string,
    now = new Date(),
  ): Promise<ConfirmationResolutionDTO> {
    const result = await confirmationRepository.confirmDeleteTask(userId, confirmationId, now);

    if (result.outcome === 'not_found') {
      throw new NotFoundError('Confirmation not found');
    }
    if (result.outcome === 'expired') {
      throw new ConflictError('Confirmation has expired');
    }
    if (result.outcome === 'already_resolved') {
      throw new ConflictError(`Confirmation has already been ${result.status.toLowerCase()}`);
    }

    const taskId = String(result.action.payload.taskId ?? '');
    const title = String(result.action.payload.title ?? 'Task');

    return {
      confirmationId: result.action.id,
      status: 'CONFIRMED',
      actionType: result.action.actionType,
      taskId,
      title,
      summary: result.taskDeleted
        ? `Deleted "${title}"`
        : `Confirmed deletion for "${title}" (already removed)`,
    };
  },

  async cancel(
    userId: string,
    confirmationId: string,
    now = new Date(),
  ): Promise<ConfirmationResolutionDTO> {
    const result = await confirmationRepository.cancel(userId, confirmationId, now);

    if (result.outcome === 'not_found') {
      throw new NotFoundError('Confirmation not found');
    }
    if (result.outcome === 'expired') {
      throw new ConflictError('Confirmation has expired');
    }
    if (result.outcome === 'already_resolved') {
      throw new ConflictError(`Confirmation has already been ${result.status.toLowerCase()}`);
    }

    const taskId = String(result.action.payload.taskId ?? '');
    const title = String(result.action.payload.title ?? 'Task');

    return {
      confirmationId: result.action.id,
      status: 'CANCELLED',
      actionType: result.action.actionType,
      taskId,
      title,
      summary: `Cancelled deletion of "${title}"`,
    };
  },
};
