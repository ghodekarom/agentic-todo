import type { UIMessage } from 'ai';
import { NotFoundError } from '@/lib/errors';
import {
  conversationRepository,
  type ConversationRecord,
  type MessageRecord,
} from '@/repositories/conversation.repository';
import type {
  ConversationDTO,
  ConversationDetailDTO,
  ConversationMessageDTO,
} from '@/validation/conversation.schema';

function toConversationDTO(record: ConversationRecord): ConversationDTO {
  return {
    id: record.id,
    userId: record.userId,
    title: record.title,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toMessageDTO(record: MessageRecord): ConversationMessageDTO {
  return {
    id: record.id,
    conversationId: record.conversationId,
    role: record.role,
    parts: record.parts,
    createdAt: record.createdAt.toISOString(),
  };
}

function extractAutoTitle(parts: unknown[]): string | null {
  for (const part of parts) {
    if (
      part &&
      typeof part === 'object' &&
      'type' in part &&
      (part as { type: unknown }).type === 'text' &&
      'text' in part &&
      typeof (part as { text: unknown }).text === 'string'
    ) {
      const text = (part as { text: string }).text.trim();
      if (text.length > 0) {
        return text.length > 80 ? `${text.slice(0, 77)}...` : text;
      }
    }
  }
  return null;
}

export const conversationService = {
  async create(userId: string, title?: string): Promise<ConversationDTO> {
    const normalizedTitle = title && title.trim() !== '' ? title.trim() : null;
    const record = await conversationRepository.create(userId, normalizedTitle);
    return toConversationDTO(record);
  },

  async list(userId: string): Promise<ConversationDTO[]> {
    const records = await conversationRepository.findAll(userId);
    return records.map(toConversationDTO);
  },

  async getById(userId: string, id: string): Promise<ConversationDTO> {
    const record = await conversationRepository.findById(userId, id);
    if (!record) {
      throw new NotFoundError('Conversation not found');
    }
    return toConversationDTO(record);
  },

  async getWithMessages(userId: string, id: string): Promise<ConversationDetailDTO> {
    const result = await conversationRepository.findMessages(userId, id);
    if (!result) {
      throw new NotFoundError('Conversation not found');
    }
    return {
      ...toConversationDTO(result.conversation),
      messages: result.messages.map(toMessageDTO),
    };
  },

  async rename(userId: string, id: string, title: string): Promise<ConversationDTO> {
    const updated = await conversationRepository.updateTitle(userId, id, title.trim());
    if (!updated) {
      throw new NotFoundError('Conversation not found');
    }
    return toConversationDTO(updated);
  },

  async delete(userId: string, id: string): Promise<void> {
    const deleted = await conversationRepository.delete(userId, id);
    if (!deleted) {
      throw new NotFoundError('Conversation not found');
    }
  },

  async ensureConversation(userId: string, conversationId?: string): Promise<ConversationDTO> {
    if (conversationId) {
      return this.getById(userId, conversationId);
    }
    return this.create(userId);
  },

  async appendMessage(
    userId: string,
    conversationId: string,
    role: 'user' | 'assistant',
    parts: unknown[],
  ): Promise<ConversationMessageDTO> {
    const autoTitle = role === 'user' ? extractAutoTitle(parts) : null;
    const inserted = await conversationRepository.appendMessage(
      userId,
      conversationId,
      role,
      parts,
      autoTitle,
    );
    if (!inserted) {
      throw new NotFoundError('Conversation not found');
    }
    return toMessageDTO(inserted);
  },

  async getRecentUIMessages(
    userId: string,
    conversationId: string,
    limit: number,
  ): Promise<UIMessage[]> {
    const result = await conversationRepository.findMessages(userId, conversationId, limit);
    if (!result) {
      throw new NotFoundError('Conversation not found');
    }
    return result.messages.map((m) => ({
      id: m.id,
      role: m.role,
      parts: m.parts as UIMessage['parts'],
    }));
  },
};
