import { z } from 'zod';

export const conversationIdParamSchema = z.object({
  id: z.string().uuid('Conversation id must be a valid UUID'),
});

export const createConversationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title cannot be empty')
    .max(200, 'Title must be at most 200 characters')
    .optional(),
});

export const renameConversationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type RenameConversationInput = z.infer<typeof renameConversationSchema>;

export interface ConversationDTO {
  id: string;
  userId: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationMessageDTO {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  parts: unknown[];
  createdAt: string;
}

export interface ConversationDetailDTO extends ConversationDTO {
  messages: ConversationMessageDTO[];
}
