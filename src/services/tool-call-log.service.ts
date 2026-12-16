import {
  toolCallLogRepository,
  type CreateToolCallLogInput,
  type ToolCallLogRecord,
} from '@/repositories/tool-call-log.repository';
import { conversationService } from './conversation.service';

export interface ToolCallLogDTO {
  id: string;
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
  createdAt: string;
}

export interface ConversationTraceDTO {
  logs: ToolCallLogDTO[];
  summary: {
    totalCalls: number;
    totalDurationMs: number;
    totalInputTokens: number;
    totalOutputTokens: number;
  };
}

function toDTO(record: ToolCallLogRecord): ToolCallLogDTO {
  return {
    id: record.id,
    conversationId: record.conversationId,
    messageId: record.messageId,
    stepIndex: record.stepIndex,
    toolName: record.toolName,
    arguments: record.arguments,
    result: record.result,
    status: record.status,
    durationMs: record.durationMs,
    inputTokens: record.inputTokens,
    outputTokens: record.outputTokens,
    createdAt: record.createdAt.toISOString(),
  };
}

export const toolCallLogService = {
  async recordLogs(entries: CreateToolCallLogInput[]): Promise<ToolCallLogDTO[]> {
    const rows = await toolCallLogRepository.insertMany(entries);
    return rows.map(toDTO);
  },

  async getTraceForConversation(
    userId: string,
    conversationId: string,
  ): Promise<ConversationTraceDTO> {
    await conversationService.getById(userId, conversationId);
    const records = await toolCallLogRepository.findByConversation(userId, conversationId);
    const logs = records.map(toDTO);

    const seenMessages = new Set<string>();
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalDurationMs = 0;

    for (const log of logs) {
      totalDurationMs += log.durationMs;
      const usageKey = log.messageId ?? log.id;
      if (!seenMessages.has(usageKey)) {
        seenMessages.add(usageKey);
        totalInputTokens += log.inputTokens ?? 0;
        totalOutputTokens += log.outputTokens ?? 0;
      }
    }

    return {
      logs,
      summary: {
        totalCalls: logs.length,
        totalDurationMs,
        totalInputTokens,
        totalOutputTokens,
      },
    };
  },
};
