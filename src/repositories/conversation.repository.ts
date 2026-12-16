import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { conversations, messages } from '@/db/schema';

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  parts: unknown[];
  createdAt: Date;
}

export const conversationRepository = {
  async create(userId: string, title: string | null = null): Promise<ConversationRecord> {
    const db = getDb();
    const [row] = await db.insert(conversations).values({ userId, title }).returning();

    if (!row) {
      throw new Error('Failed to create conversation');
    }
    return row;
  },

  async findAll(userId: string): Promise<ConversationRecord[]> {
    const db = getDb();
    return db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.updatedAt), desc(conversations.id));
  },

  async findById(userId: string, id: string): Promise<ConversationRecord | null> {
    const db = getDb();
    const [row] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
      .limit(1);

    return row ?? null;
  },

  async updateTitle(userId: string, id: string, title: string): Promise<ConversationRecord | null> {
    const db = getDb();
    const [row] = await db
      .update(conversations)
      .set({ title, updatedAt: new Date() })
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
      .returning();

    return row ?? null;
  },

  async delete(userId: string, id: string): Promise<boolean> {
    const db = getDb();
    const deleted = await db
      .delete(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
      .returning({ id: conversations.id });

    return deleted.length > 0;
  },

  async findMessages(
    userId: string,
    conversationId: string,
    limit?: number,
  ): Promise<{ conversation: ConversationRecord; messages: MessageRecord[] } | null> {
    const db = getDb();
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
      .limit(1);

    if (!conversation) {
      return null;
    }

    if (limit !== undefined) {
      const latestDesc = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(limit);

      return { conversation, messages: latestDesc.reverse() };
    }

    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt), asc(messages.id));

    return { conversation, messages: rows };
  },

  async appendMessage(
    userId: string,
    conversationId: string,
    role: 'user' | 'assistant',
    parts: unknown[],
    autoTitle?: string | null,
  ): Promise<MessageRecord | null> {
    const db = getDb();

    return db.transaction(async (tx) => {
      const [conv] = await tx
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
        .limit(1);

      if (!conv) {
        return null;
      }

      const now = new Date();
      const [inserted] = await tx
        .insert(messages)
        .values({
          conversationId,
          role,
          parts,
          createdAt: now,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to append message');
      }

      const nextTitle =
        conv.title === null && autoTitle && autoTitle.trim() !== '' ? autoTitle.trim() : conv.title;

      await tx
        .update(conversations)
        .set({
          updatedAt: now,
          ...(nextTitle !== conv.title ? { title: nextTitle } : {}),
        })
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));

      return inserted;
    });
  },
};
