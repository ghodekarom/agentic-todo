import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { toolCallLogs } from '@/db/schema';

export interface CreateToolCallLogInput {
  userId: string;
  conversationId: string | null;
  messageId: string | null;
  stepIndex: number;
  toolName: string;
  arguments: unknown;
  result: unknown;
  status: 'success' | 'error';
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface ToolCallLogRecord {
  id: string;
  userId: string;
  conversationId: string | null;
  messageId: string | null;
  stepIndex: number;
  toolName: string;
  arguments: unknown;
  result: unknown;
  status: string;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  createdAt: Date;
}

export const toolCallLogRepository = {
  async insertMany(entries: CreateToolCallLogInput[]): Promise<ToolCallLogRecord[]> {
    if (entries.length === 0) return [];
    const db = getDb();
    return db.insert(toolCallLogs).values(entries).returning();
  },

  async findByConversation(userId: string, conversationId: string): Promise<ToolCallLogRecord[]> {
    const db = getDb();
    return db
      .select()
      .from(toolCallLogs)
      .where(and(eq(toolCallLogs.userId, userId), eq(toolCallLogs.conversationId, conversationId)))
      .orderBy(asc(toolCallLogs.createdAt), asc(toolCallLogs.stepIndex), asc(toolCallLogs.id));
  },
};
