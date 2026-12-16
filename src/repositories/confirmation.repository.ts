import { and, eq, gt } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { pendingActions, tasks } from '@/db/schema';
import type { PendingActionStatus } from '@/validation/confirmation.schema';

export interface PendingActionRecord {
  id: string;
  userId: string;
  conversationId: string | null;
  actionType: string;
  payload: Record<string, unknown>;
  status: PendingActionStatus;
  createdAt: Date;
  expiresAt: Date;
  resolvedAt: Date | null;
}

export type ConfirmExecutionOutcome =
  | { outcome: 'confirmed'; action: PendingActionRecord; taskDeleted: boolean }
  | { outcome: 'not_found' }
  | { outcome: 'expired' }
  | { outcome: 'already_resolved'; status: PendingActionStatus };

export type CancelExecutionOutcome =
  | { outcome: 'cancelled'; action: PendingActionRecord }
  | { outcome: 'not_found' }
  | { outcome: 'expired' }
  | { outcome: 'already_resolved'; status: PendingActionStatus };

export const confirmationRepository = {
  async create(input: {
    userId: string;
    conversationId: string | null;
    actionType: string;
    payload: Record<string, unknown>;
    expiresAt: Date;
  }): Promise<PendingActionRecord> {
    const db = getDb();
    const [row] = await db
      .insert(pendingActions)
      .values({
        userId: input.userId,
        conversationId: input.conversationId,
        actionType: input.actionType,
        payload: input.payload,
        status: 'PENDING',
        expiresAt: input.expiresAt,
      })
      .returning();

    if (!row) {
      throw new Error('Failed to create pending action');
    }
    return row;
  },

  async findById(userId: string, id: string): Promise<PendingActionRecord | null> {
    const db = getDb();
    const [row] = await db
      .select()
      .from(pendingActions)
      .where(and(eq(pendingActions.id, id), eq(pendingActions.userId, userId)))
      .limit(1);

    return row ?? null;
  },

  async confirmDeleteTask(userId: string, id: string, now: Date): Promise<ConfirmExecutionOutcome> {
    const db = getDb();

    return db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(pendingActions)
        .set({ status: 'CONFIRMED', resolvedAt: now })
        .where(
          and(
            eq(pendingActions.id, id),
            eq(pendingActions.userId, userId),
            eq(pendingActions.status, 'PENDING'),
            gt(pendingActions.expiresAt, now),
          ),
        )
        .returning();

      if (!claimed) {
        const [existing] = await tx
          .select()
          .from(pendingActions)
          .where(and(eq(pendingActions.id, id), eq(pendingActions.userId, userId)))
          .limit(1);

        if (!existing) {
          return { outcome: 'not_found' };
        }
        if (existing.status === 'PENDING' && existing.expiresAt.getTime() <= now.getTime()) {
          await tx
            .update(pendingActions)
            .set({ status: 'EXPIRED', resolvedAt: now })
            .where(and(eq(pendingActions.id, id), eq(pendingActions.userId, userId)));
          return { outcome: 'expired' };
        }
        if (existing.status === 'EXPIRED') {
          return { outcome: 'expired' };
        }
        return { outcome: 'already_resolved', status: existing.status };
      }

      const taskId = typeof claimed.payload.taskId === 'string' ? claimed.payload.taskId : '';
      if (!taskId) {
        throw new Error('Pending action payload missing taskId');
      }

      const deleted = await tx
        .delete(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
        .returning({ id: tasks.id });

      return { outcome: 'confirmed', action: claimed, taskDeleted: deleted.length > 0 };
    });
  },

  async cancel(userId: string, id: string, now: Date): Promise<CancelExecutionOutcome> {
    const db = getDb();

    return db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(pendingActions)
        .set({ status: 'CANCELLED', resolvedAt: now })
        .where(
          and(
            eq(pendingActions.id, id),
            eq(pendingActions.userId, userId),
            eq(pendingActions.status, 'PENDING'),
            gt(pendingActions.expiresAt, now),
          ),
        )
        .returning();

      if (!claimed) {
        const [existing] = await tx
          .select()
          .from(pendingActions)
          .where(and(eq(pendingActions.id, id), eq(pendingActions.userId, userId)))
          .limit(1);

        if (!existing) {
          return { outcome: 'not_found' };
        }
        if (existing.status === 'PENDING' && existing.expiresAt.getTime() <= now.getTime()) {
          await tx
            .update(pendingActions)
            .set({ status: 'EXPIRED', resolvedAt: now })
            .where(and(eq(pendingActions.id, id), eq(pendingActions.userId, userId)));
          return { outcome: 'expired' };
        }
        if (existing.status === 'EXPIRED') {
          return { outcome: 'expired' };
        }
        return { outcome: 'already_resolved', status: existing.status };
      }

      return { outcome: 'cancelled', action: claimed };
    });
  },
};
