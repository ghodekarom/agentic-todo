import { safeValidateUIMessages, type UIMessage } from 'ai';
import { NextRequest } from 'next/server';
import { streamChatReply } from '@/agent/run-agent';
import { getCurrentUserId } from '@/lib/current-user';
import { getServerEnv } from '@/lib/env';
import { ValidationError } from '@/lib/errors';
import { handleRoute } from '@/lib/http';
import { conversationService } from '@/services/conversation.service';
import { toolCallLogService } from '@/services/tool-call-log.service';
import { chatRequestSchema } from '@/validation/chat.schema';

export const maxDuration = 30;

export const POST = handleRoute(async ({ requestId }, req: NextRequest) => {
  const userId = getCurrentUserId();
  const env = getServerEnv();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }

  const parsed = chatRequestSchema.parse(body);
  const rawLatest = parsed.message ?? parsed.messages?.at(-1);
  if (!rawLatest || rawLatest.role !== 'user') {
    throw new ValidationError('Latest message must be a user message');
  }

  const validatedNew = await safeValidateUIMessages<UIMessage>({
    messages: [rawLatest],
  });
  if (!validatedNew.success || validatedNew.data.length === 0) {
    throw new ValidationError('Invalid chat message format');
  }

  const newUserMessage = validatedNew.data[0]!;
  const requestedConversationId = parsed.conversationId ?? parsed.id;
  const conversation = await conversationService.ensureConversation(
    userId,
    requestedConversationId,
  );

  await conversationService.appendMessage(userId, conversation.id, 'user', newUserMessage.parts);

  const history = await conversationService.getRecentUIMessages(
    userId,
    conversation.id,
    env.MAX_HISTORY_MESSAGES,
  );

  return streamChatReply({
    messages: history,
    requestId,
    userId,
    conversationId: conversation.id,
    onAssistantFinished: async ({ parts, toolLogs }) => {
      const savedMsg = await conversationService.appendMessage(
        userId,
        conversation.id,
        'assistant',
        parts,
      );

      if (toolLogs.length > 0) {
        await toolCallLogService.recordLogs(
          toolLogs.map((log) => ({
            userId,
            conversationId: conversation.id,
            messageId: savedMsg.id,
            stepIndex: log.stepIndex,
            toolName: log.toolName,
            arguments: log.arguments,
            result: log.result,
            status: log.status,
            durationMs: log.durationMs,
            inputTokens: log.inputTokens,
            outputTokens: log.outputTokens,
          })),
        );
      }
    },
  });
});
