'use client';

import { useEffect, useRef } from 'react';
import { getToolName, isToolUIPart, type UIMessage } from 'ai';
import { Sparkles } from 'lucide-react';
import { ConfirmationCard } from './ConfirmationCard';
import { ToolCallCard } from './ToolCallCard';

interface MessageListProps {
  messages: UIMessage[];
  isStreaming?: boolean;
  onQuickPrompt?: (prompt: string) => void;
  onConfirmationResolved?: (outcome: {
    status: 'CONFIRMED' | 'CANCELLED';
    summary: string;
  }) => void;
}

const EXAMPLE_PROMPTS = [
  'Add task buy milk tomorrow 5pm',
  'kal 5 baje milk lana add kar',
  'Show my pending tasks',
  'Set all overdue tasks to high priority',
];

interface ConfirmationPayload {
  confirmationId: string;
  title: string;
  summary: string;
  expiresAt?: string;
}

function extractConfirmationPayload(output: unknown): ConfirmationPayload | null {
  if (!output || typeof output !== 'object') return null;
  const envelope = output as { ok?: unknown; data?: unknown };
  if (envelope.ok !== true || !envelope.data || typeof envelope.data !== 'object') return null;
  const data = envelope.data as Record<string, unknown>;
  if (
    data.status === 'confirmation_required' &&
    typeof data.confirmationId === 'string' &&
    typeof data.title === 'string'
  ) {
    return {
      confirmationId: data.confirmationId,
      title: data.title,
      summary: typeof data.summary === 'string' ? data.summary : `Delete "${data.title}"`,
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
    };
  }
  return null;
}

export function MessageList({
  messages,
  isStreaming = false,
  onQuickPrompt,
  onConfirmationResolved,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-agent-border bg-agent-subtle text-agent shadow-[var(--elev-1)]">
          <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h3 className="mt-3.5 text-[18px] font-semibold leading-6 text-ink">
          Manage tasks with Todo
        </h3>
        <p className="mt-1 max-w-[360px] text-[13px] leading-[19px] text-ink-2">
          Ask in English or Hinglish to create, filter, update, complete, or safely delete tasks.
        </p>

        {onQuickPrompt && (
          <div className="mt-5 flex max-w-[460px] flex-wrap justify-center gap-2">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onQuickPrompt(prompt)}
                className="rounded-full border border-agent-border bg-agent-subtle/70 px-3 py-1.5 text-[12px] font-medium text-agent transition-all hover:bg-agent-subtle hover:shadow-[var(--elev-1)]"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const lastMessage = messages[messages.length - 1];
  const showThinkingDots =
    isStreaming &&
    (!lastMessage ||
      lastMessage.role === 'user' ||
      lastMessage.parts.every((p) => p.type === 'text' && !p.text));

  return (
    <div className="flex-1 space-y-3.5 overflow-y-auto p-4" aria-label="Chat messages">
      {messages.map((message) => {
        const isUser = message.role === 'user';

        return (
          <div
            key={message.id}
            data-role={message.role}
            className={[
              'flex flex-col gap-1.5 px-4 py-3 text-[14.5px] leading-[22px]',
              isUser
                ? 'ml-auto max-w-[85%] rounded-2xl rounded-br-sm border border-primary/20 bg-primary-subtle text-ink'
                : 'mr-auto max-w-[94%] rounded-2xl rounded-bl-sm border border-line bg-raised text-ink shadow-[var(--elev-1)]',
            ].join(' ')}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={[
                  'inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold',
                  isUser ? 'bg-primary text-ink-on-primary' : 'bg-agent-subtle text-agent',
                ].join(' ')}
                aria-hidden="true"
              >
                {isUser ? 'Y' : 'T'}
              </span>
              <span
                className={[
                  'text-[12px] font-semibold leading-4',
                  isUser ? 'text-primary' : 'text-agent',
                ].join(' ')}
              >
                {isUser ? 'You' : 'Todo AI'}
              </span>
            </div>

            {message.parts.map((part, idx) => {
              if (part.type === 'text') {
                if (!part.text) return null;
                return (
                  <p key={`${message.id}-text-${idx}`} className="whitespace-pre-wrap break-words">
                    {part.text}
                  </p>
                );
              }

              if (isToolUIPart(part)) {
                const toolName = getToolName(part);
                const output = 'output' in part ? part.output : undefined;
                const errorText = 'errorText' in part ? part.errorText : undefined;
                const confirmation =
                  part.state === 'output-available' ? extractConfirmationPayload(output) : null;

                return (
                  <div key={`${message.id}-tool-${part.toolCallId}`}>
                    <ToolCallCard
                      toolName={toolName}
                      state={part.state}
                      input={part.input}
                      output={output}
                      errorText={errorText}
                    />
                    {confirmation && (
                      <ConfirmationCard
                        confirmationId={confirmation.confirmationId}
                        title={confirmation.title}
                        summary={confirmation.summary}
                        expiresAt={confirmation.expiresAt}
                        onResolved={onConfirmationResolved}
                      />
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        );
      })}
      {showThinkingDots && (
        <div className="mr-auto inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-line bg-raised px-3.5 py-2 text-[13px] text-ink-2 shadow-[var(--elev-1)]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-agent" />
          <span>Thinking...</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
