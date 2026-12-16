import { z } from 'zod';

export const confirmationIdParamSchema = z.object({
  id: z.string().uuid('Confirmation id must be a valid UUID'),
});

export type PendingActionStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';

export interface PendingActionDTO {
  id: string;
  userId: string;
  conversationId: string | null;
  actionType: string;
  payload: Record<string, unknown>;
  status: PendingActionStatus;
  createdAt: string;
  expiresAt: string;
  resolvedAt: string | null;
}

export interface ConfirmationResolutionDTO {
  confirmationId: string;
  status: 'CONFIRMED' | 'CANCELLED';
  actionType: string;
  taskId: string;
  title: string;
  summary: string;
}
