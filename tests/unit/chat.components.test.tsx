// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { UIMessage } from 'ai';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const mockMutate = vi.fn();
const mockSendMessage = vi.fn();
const mockStop = vi.fn();
const mockRegenerate = vi.fn();
const mockClearError = vi.fn();

let mockChatState: {
  messages: UIMessage[];
  status: 'ready' | 'submitted' | 'streaming' | 'error';
  error: Error | undefined;
} = {
  messages: [],
  status: 'ready',
  error: undefined,
};

const CONV_ID = '550e8400-e29b-41d4-a716-446655440010';

const mockConversations = [
  {
    id: CONV_ID,
    userId: 'local-user',
    title: 'Shopping list',
    createdAt: '2026-12-15T12:00:00.000Z',
    updatedAt: '2026-12-15T12:00:00.000Z',
  },
];

const mockDetail = {
  ...mockConversations[0]!,
  messages: [],
};

vi.mock('@ai-sdk/react', () => ({
  useChat: () => ({
    messages: mockChatState.messages,
    status: mockChatState.status,
    error: mockChatState.error,
    sendMessage: mockSendMessage,
    stop: mockStop,
    regenerate: mockRegenerate,
    clearError: mockClearError,
  }),
}));

vi.mock('swr', async () => {
  const actual = await vi.importActual<typeof import('swr')>('swr');
  return {
    ...actual,
    default: (key: string | null) => {
      if (key === '/api/conversations') {
        return { data: mockConversations, isLoading: false, mutate: mockMutate };
      }
      if (key === `/api/conversations/${CONV_ID}`) {
        return { data: mockDetail, isLoading: false, mutate: mockMutate };
      }
      if (key === `/api/conversations/${CONV_ID}/trace`) {
        return {
          data: {
            logs: [
              {
                id: 'log-1',
                conversationId: CONV_ID,
                messageId: 'm-1',
                stepIndex: 0,
                toolName: 'createTask',
                arguments: { title: 'Buy milk' },
                result: { ok: true },
                status: 'success',
                durationMs: 24,
                inputTokens: 120,
                outputTokens: 30,
                createdAt: '2026-12-15T12:00:00.000Z',
              },
            ],
            summary: {
              totalCalls: 1,
              totalDurationMs: 24,
              totalInputTokens: 120,
              totalOutputTokens: 30,
            },
          },
          isLoading: false,
          mutate: mockMutate,
        };
      }
      return { data: undefined, isLoading: false, mutate: mockMutate };
    },
    useSWRConfig: () => ({
      mutate: mockMutate,
    }),
  };
});

import { ChatPanel } from '@/components/chat/ChatPanel';
import { ConfirmationCard } from '@/components/chat/ConfirmationCard';
import { ConversationSidebar } from '@/components/chat/ConversationSidebar';
import { MessageList } from '@/components/chat/MessageList';
import { ToolCallCard } from '@/components/chat/ToolCallCard';
import { TracePanel } from '@/components/chat/TracePanel';

const mockConfirmAction = vi.fn();
const mockCancelAction = vi.fn();

vi.mock('@/lib/api-client', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api-client')>('@/lib/api-client');
  return {
    ...actual,
    confirmActionApi: (...args: Parameters<typeof actual.confirmActionApi>) =>
      mockConfirmAction(...args),
    cancelActionApi: (...args: Parameters<typeof actual.cancelActionApi>) =>
      mockCancelAction(...args),
  };
});

describe('Phase 4 & 5 chat UI component tests (FR-CHAT-001 to 003, 005, 006)', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.localStorage.clear();
    mockChatState = { messages: [], status: 'ready', error: undefined };
  });

  it('renders ToolCallCard for running, success, and error states with expandable details', () => {
    const { rerender } = render(
      <ToolCallCard
        toolName="createTask"
        state="input-available"
        input={{ title: 'Buy milk', priority: 'MEDIUM' }}
      />,
    );

    expect(screen.getByText('Create task')).toBeInTheDocument();
    expect(screen.getByText('Working')).toBeInTheDocument();
    expect(screen.getByText('Running...')).toBeInTheDocument();

    rerender(
      <ToolCallCard
        toolName="createTask"
        state="output-available"
        input={{ title: 'Buy milk', priority: 'MEDIUM' }}
        output={{ ok: true, data: { id: '1', title: 'Buy milk' } }}
      />,
    );

    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Created "Buy milk"')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /show details/i }));
    expect(screen.getByText('Arguments')).toBeInTheDocument();
    expect(screen.getByText('Result')).toBeInTheDocument();

    rerender(
      <ToolCallCard
        toolName="completeTask"
        state="output-available"
        input={{ id: 'bad-id' }}
        output={{ ok: false, error: { code: 'NOT_FOUND', message: 'Task not found' } }}
      />,
    );

    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('NOT_FOUND: Task not found')).toBeInTheDocument();
  });

  it('renders user and assistant messages with embedded tool call parts in MessageList', () => {
    const messages: UIMessage[] = [
      {
        id: 'm-user',
        role: 'user',
        parts: [{ type: 'text', text: 'kal 5 baje milk lana add kar' }],
      },
      {
        id: 'm-assistant',
        role: 'assistant',
        parts: [
          {
            type: 'tool-createTask',
            toolCallId: 'tc-1',
            state: 'output-available',
            input: { title: 'milk lana', dueDate: '2026-12-16T17:00:00+05:30' },
            output: { ok: true, data: { id: 'task-1', title: 'milk lana' } },
          } as UIMessage['parts'][number],
          {
            type: 'text',
            text: 'Kal 5 baje ke liye "milk lana" task add kar diya hai.',
          },
        ],
      },
    ];

    render(<MessageList messages={messages} />);

    expect(screen.getByText('kal 5 baje milk lana add kar')).toBeInTheDocument();
    expect(screen.getByTestId('tool-call-card-createTask')).toBeInTheDocument();
    expect(screen.getByText('Created "milk lana"')).toBeInTheDocument();
    expect(
      screen.getByText('Kal 5 baje ke liye "milk lana" task add kar diya hai.'),
    ).toBeInTheDocument();
  });

  it('auto-refreshes tasks SWR cache after successful mutating tool call and shows Stop/Retry controls', () => {
    mockChatState = {
      status: 'streaming',
      error: undefined,
      messages: [
        {
          id: 'm-1',
          role: 'assistant',
          parts: [
            {
              type: 'tool-createTask',
              toolCallId: 'tc-mut-1',
              state: 'output-available',
              input: { title: 'milk lana' },
              output: { ok: true, data: { id: 't1', title: 'milk lana' } },
            } as UIMessage['parts'][number],
          ],
        },
      ],
    };

    const { rerender } = render(<ChatPanel />);

    expect(mockMutate).toHaveBeenCalled();
    const matcher = mockMutate.mock.calls.find((call) => typeof call[0] === 'function')?.[0] as
      ((key: unknown) => boolean) | undefined;
    expect(matcher).toBeDefined();
    expect(matcher?.('/api/tasks?status=all')).toBe(true);
    expect(matcher?.('/api/health')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    expect(mockStop).toHaveBeenCalledTimes(1);

    mockChatState = {
      ...mockChatState,
      status: 'error',
      error: new Error('Network error'),
    };
    rerender(<ChatPanel />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The assistant is currently unavailable. Please try again.',
    );
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(mockRegenerate).toHaveBeenCalledTimes(1);
  });

  it('supports creating, renaming, and confirmed deleting in ConversationSidebar (FR-CHAT-005, FR-CONV-007)', async () => {
    const onSelect = vi.fn();
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onRename = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);

    render(
      <ConversationSidebar
        conversations={mockConversations}
        activeId={CONV_ID}
        onSelect={onSelect}
        onCreate={onCreate}
        onRename={onRename}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /new conversation/i }));
    expect(onCreate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /rename "shopping list"/i }));
    const input = screen.getByLabelText('Conversation title');
    fireEvent.change(input, { target: { value: 'Groceries' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save title' }));
    expect(onRename).toHaveBeenCalledWith(CONV_ID, 'Groceries');
    await waitFor(() => {
      expect(screen.queryByLabelText('Conversation title')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /delete "shopping list"/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete conversation' }));
    expect(onDelete).toHaveBeenCalledWith(CONV_ID);
  });

  it('renders ConfirmationCard and calls confirm endpoint + refreshes tasks (FR-CHAT-007)', async () => {
    const onResolved = vi.fn();
    mockConfirmAction.mockResolvedValue({
      confirmation: {
        confirmationId: 'conf-1',
        status: 'CONFIRMED',
        actionType: 'DELETE_TASK',
        taskId: 't-1',
        title: 'Buy milk',
        summary: 'Deleted "Buy milk"',
      },
    });

    render(
      <ConfirmationCard
        confirmationId="conf-1"
        title="Buy milk"
        summary='Delete "Buy milk"'
        onResolved={onResolved}
      />,
    );

    expect(screen.getByText('Confirmation required')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockConfirmAction).toHaveBeenCalledWith('conf-1');
    });
    expect(screen.getByText(/Confirmed: deleted/i)).toBeInTheDocument();
    expect(mockMutate).toHaveBeenCalled();
    expect(onResolved).toHaveBeenCalledWith({
      status: 'CONFIRMED',
      summary: 'Deleted "Buy milk"',
    });
  });

  it('renders TracePanel with tool call steps, duration, and token usage (FR-CHAT-004)', () => {
    render(<TracePanel conversationId={CONV_ID} />);

    expect(screen.getAllByText('24 ms')).toHaveLength(2);
    expect(screen.getByText('150')).toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByText('createTask')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /show details/i }));
    expect(screen.getByText('Arguments')).toBeInTheDocument();
  });
});
