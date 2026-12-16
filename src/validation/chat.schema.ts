import { z } from 'zod';

export const chatMessagePartSchema = z
  .object({
    type: z.string().min(1),
  })
  .passthrough();

export const chatMessageInputSchema = z
  .object({
    id: z.string().min(1),
    role: z.enum(['user', 'assistant', 'system']),
    parts: z.array(chatMessagePartSchema).min(1),
  })
  .passthrough();

export const chatRequestSchema = z
  .object({
    id: z.string().uuid('Conversation id must be a valid UUID').optional(),
    conversationId: z.string().uuid('Conversation id must be a valid UUID').optional(),
    message: chatMessageInputSchema.optional(),
    messages: z.array(chatMessageInputSchema).min(1, 'At least one message is required').optional(),
  })
  .refine((data) => Boolean(data.message || (data.messages && data.messages.length > 0)), {
    message: 'At least one message is required',
  });

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
