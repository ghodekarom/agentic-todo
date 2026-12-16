import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateText,
  stepCountIs,
  streamText,
  type LanguageModel,
  type UIMessage,
} from 'ai';
import { getServerEnv } from '@/lib/env';
import { ModelUnavailableError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { AgentContext } from './context';
import { getLanguageModel } from './model';
import { buildSystemPrompt } from './prompts';
import { buildTaskTools } from './tools';

export interface RecordedToolLog {
  stepIndex: number;
  toolName: string;
  arguments: unknown;
  result: unknown;
  status: 'success' | 'error';
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface RunChatOptions {
  messages: UIMessage[];
  requestId: string;
  userId: string;
  conversationId?: string;
  modelOverride?: LanguageModel;
  now?: Date;
  onAssistantFinished?: (payload: {
    parts: UIMessage['parts'];
    toolLogs: RecordedToolLog[];
  }) => Promise<void> | void;
  /** @deprecated Prefer onAssistantFinished for message + tool-log persistence */
  onAssistantMessage?: (parts: UIMessage['parts']) => Promise<void> | void;
}

export interface RunAgentTurnOptions {
  prompt: string;
  userId: string;
  requestId?: string;
  conversationId?: string;
  modelOverride?: LanguageModel;
  now?: Date;
}

function isEnvelopeError(output: unknown): boolean {
  if (!output || typeof output !== 'object') return false;
  return (output as { ok?: unknown }).ok === false;
}

/**
 * Streams a chat response with all 7 task tools, MAX_AGENT_STEPS limit,
 * tool call timing capture, and token usage logging.
 */
export async function streamChatReply({
  messages,
  requestId,
  userId,
  conversationId,
  modelOverride,
  now = new Date(),
  onAssistantFinished,
  onAssistantMessage,
}: RunChatOptions): Promise<Response> {
  const env = getServerEnv();
  const model = getLanguageModel(modelOverride);

  const boundedMessages = messages.slice(-env.MAX_HISTORY_MESSAGES);
  const modelMessages = await convertToModelMessages(boundedMessages);
  const instructions = buildSystemPrompt({ now, timezone: env.APP_TIMEZONE });

  const ctx: AgentContext = {
    userId,
    conversationId,
    now,
    timezone: env.APP_TIMEZONE,
  };

  const baseTools = buildTaskTools(ctx);
  const durationByCallId = new Map<string, number>();

  function withTiming<TTool extends { execute?: (...args: never[]) => unknown }>(
    toolDef: TTool,
  ): TTool {
    const origExecute = toolDef.execute;
    if (!origExecute) return toolDef;
    return {
      ...toolDef,
      execute: async (
        input: Parameters<NonNullable<TTool['execute']>>[0],
        options: Parameters<NonNullable<TTool['execute']>>[1],
      ) => {
        const t0 = Date.now();
        try {
          return await (origExecute as (i: unknown, o: unknown) => Promise<unknown>)(
            input,
            options,
          );
        } finally {
          const callId = (options as { toolCallId?: string } | undefined)?.toolCallId;
          if (callId) {
            durationByCallId.set(callId, Date.now() - t0);
          }
        }
      },
    };
  }

  const instrumentedTools = {
    createTask: withTiming(baseTools.createTask),
    getAllTasks: withTiming(baseTools.getAllTasks),
    getTaskById: withTiming(baseTools.getTaskById),
    updateTask: withTiming(baseTools.updateTask),
    deleteTask: withTiming(baseTools.deleteTask),
    completeTask: withTiming(baseTools.completeTask),
    getPendingTasks: withTiming(baseTools.getPendingTasks),
  };

  const maxSteps = env.MAX_AGENT_STEPS;
  const startedAt = Date.now();

  try {
    const result = streamText({
      model,
      instructions,
      messages: modelMessages,
      tools: instrumentedTools,
      stopWhen: stepCountIs(maxSteps),
      maxOutputTokens: env.MAX_OUTPUT_TOKENS,
      timeout: { totalMs: 45_000 },
      onError: ({ error }) => {
        logger.error('LLM stream error', {
          requestId,
          userId,
          conversationId,
          provider: env.AI_PROVIDER,
          model: env.AI_MODEL,
          error,
        });
      },
      onFinish: ({ usage, finishReason, steps }) => {
        logger.info('Chat completion finished', {
          requestId,
          userId,
          conversationId,
          provider: env.AI_PROVIDER,
          model: env.AI_MODEL,
          stepCount: steps.length,
          maxSteps,
          historyCount: boundedMessages.length,
          maxHistory: env.MAX_HISTORY_MESSAGES,
          maxOutputTokens: env.MAX_OUTPUT_TOKENS,
          finishReason,
          usage,
          durationMs: Date.now() - startedAt,
        });
      },
    });

    const stream = createUIMessageStream({
      originalMessages: boundedMessages,
      execute: async ({ writer }) => {
        writer.merge(
          result.toUIMessageStream({
            sendFinish: false,
            onError: (error) => {
              logger.error('UI message stream error', {
                requestId,
                userId,
                conversationId,
                provider: env.AI_PROVIDER,
                model: env.AI_MODEL,
                error,
              });
              return 'The assistant is currently unavailable. Please try again.';
            },
          }),
        );

        const steps = await result.steps;
        const lastStep = steps.at(-1);
        const stoppedAtLimit = steps.length >= maxSteps && lastStep?.finishReason === 'tool-calls';

        if (stoppedAtLimit) {
          const noticeId = `step-limit-${requestId}`;
          writer.write({ type: 'text-start', id: noticeId });
          writer.write({
            type: 'text-delta',
            id: noticeId,
            delta: `I stopped after ${maxSteps} steps; here is what was done so far. Please review and let me know if you want me to continue.`,
          });
          writer.write({ type: 'text-end', id: noticeId });
        }

        writer.write({
          type: 'finish',
          finishReason: stoppedAtLimit ? 'stop' : await result.finishReason,
        });
      },
      onEnd: async ({ responseMessage, isAborted }) => {
        if (isAborted || responseMessage.parts.length === 0) {
          return;
        }

        try {
          if (onAssistantFinished) {
            const steps = await result.steps;
            const totalUsage = await result.usage;
            const recordedLogs: RecordedToolLog[] = [];

            steps.forEach((step, stepIndex) => {
              for (const toolResult of step.toolResults) {
                recordedLogs.push({
                  stepIndex,
                  toolName: toolResult.toolName,
                  arguments: toolResult.input,
                  result: toolResult.output,
                  status: isEnvelopeError(toolResult.output) ? 'error' : 'success',
                  durationMs: durationByCallId.get(toolResult.toolCallId) ?? 0,
                  inputTokens: totalUsage.inputTokens ?? null,
                  outputTokens: totalUsage.outputTokens ?? null,
                });
              }
            });

            await onAssistantFinished({
              parts: responseMessage.parts,
              toolLogs: recordedLogs,
            });
          } else if (onAssistantMessage) {
            await onAssistantMessage(responseMessage.parts);
          }
        } catch (error) {
          logger.error('Failed to persist assistant message or trace logs', {
            requestId,
            userId,
            conversationId,
            error,
          });
        }
      },
      onError: (error) => {
        logger.error('UI message stream wrapper error', {
          requestId,
          userId,
          conversationId,
          error,
        });
        return 'The assistant is currently unavailable. Please try again.';
      },
    });

    return createUIMessageStreamResponse({
      stream,
      headers: {
        'x-request-id': requestId,
        ...(conversationId ? { 'x-conversation-id': conversationId } : {}),
      },
    });
  } catch (error) {
    logger.error('Failed to start chat stream', {
      requestId,
      userId,
      conversationId,
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      error,
    });
    throw new ModelUnavailableError();
  }
}

/**
 * Runs a single agent turn non-streaming and returns the full step trace.
 * Used by scripts/agent-cli.ts and deterministic multi-step tests.
 */
export async function runAgentTurn({
  prompt,
  userId,
  requestId = crypto.randomUUID(),
  conversationId,
  modelOverride,
  now = new Date(),
}: RunAgentTurnOptions) {
  const env = getServerEnv();
  const model = getLanguageModel(modelOverride);
  const instructions = buildSystemPrompt({ now, timezone: env.APP_TIMEZONE });

  const ctx: AgentContext = {
    userId,
    conversationId,
    now,
    timezone: env.APP_TIMEZONE,
  };
  const tools = buildTaskTools(ctx);
  const maxSteps = env.MAX_AGENT_STEPS;

  try {
    const result = await generateText({
      model,
      instructions,
      prompt,
      tools,
      stopWhen: stepCountIs(maxSteps),
      maxOutputTokens: env.MAX_OUTPUT_TOKENS,
      timeout: { totalMs: 45_000 },
    });

    const lastStep = result.steps.at(-1);
    const stoppedAtLimit =
      result.steps.length >= maxSteps && lastStep?.finishReason === 'tool-calls';

    const finalText = stoppedAtLimit
      ? [result.text.trim(), `I stopped after ${maxSteps} steps; here is what was done so far.`]
          .filter(Boolean)
          .join('\n\n')
      : result.text;

    return {
      requestId,
      text: finalText,
      steps: result.steps,
      stoppedAtLimit,
      finishReason: result.finishReason,
      usage: result.usage,
    };
  } catch (error) {
    logger.error('Agent turn failed', {
      requestId,
      userId,
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      error,
    });
    throw new ModelUnavailableError();
  }
}
