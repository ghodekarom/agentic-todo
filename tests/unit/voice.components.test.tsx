// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { UIMessage } from 'ai';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SpeechRecognitionInstance } from '@/components/chat/VoiceButton';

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

const CONV_ID = '550e8400-e29b-41d4-a716-446655440099';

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
        return {
          data: [
            {
              id: CONV_ID,
              userId: 'local-user',
              title: 'Voice chat',
              createdAt: '2026-12-16T09:00:00.000Z',
              updatedAt: '2026-12-16T09:00:00.000Z',
            },
          ],
          isLoading: false,
          mutate: mockMutate,
        };
      }
      if (key === `/api/conversations/${CONV_ID}`) {
        return {
          data: {
            id: CONV_ID,
            userId: 'local-user',
            title: 'Voice chat',
            createdAt: '2026-12-16T09:00:00.000Z',
            updatedAt: '2026-12-16T09:00:00.000Z',
            messages: [],
          },
          isLoading: false,
          mutate: mockMutate,
        };
      }
      return { data: undefined, isLoading: false, mutate: mockMutate };
    },
    useSWRConfig: () => ({ mutate: mockMutate }),
  };
});

import { ChatPanel } from '@/components/chat/ChatPanel';
import { MessageInput } from '@/components/chat/MessageInput';

interface WindowSpeechStub {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
  speechSynthesis?: {
    speak: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
  };
  SpeechSynthesisUtterance?: unknown;
}

describe('Phase 7 voice UI components (FR-VOICE-001 to FR-VOICE-004)', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    const win = window as unknown as WindowSpeechStub;
    delete win.SpeechRecognition;
    delete win.webkitSpeechRecognition;
    delete win.speechSynthesis;
    delete win.SpeechSynthesisUtterance;
    mockChatState = { messages: [], status: 'ready', error: undefined };
  });

  it('disables mic button with explanation when SpeechRecognition is unsupported (FR-VOICE-004)', () => {
    render(
      <MessageInput
        value=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isStreaming={false}
      />,
    );

    const micButton = screen.getByRole('button', {
      name: /voice input unavailable/i,
    });
    expect(micButton).toBeDisabled();
    expect(screen.getByText(/Voice input unavailable in this browser/i)).toBeInTheDocument();
  });

  it('transcribes speech into input without auto-sending by default, supports language switch, and supports opt-in auto-send (FR-VOICE-001, FR-VOICE-002)', () => {
    const instances: SpeechRecognitionInstance[] = [];
    class FakeSpeechRecognition implements SpeechRecognitionInstance {
      lang = 'en-IN';
      continuous = false;
      interimResults = true;
      onresult: SpeechRecognitionInstance['onresult'] = null;
      onerror: SpeechRecognitionInstance['onerror'] = null;
      onend: SpeechRecognitionInstance['onend'] = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    (window as unknown as WindowSpeechStub).webkitSpeechRecognition = FakeSpeechRecognition;

    const onSubmit = vi.fn();
    function Harness() {
      const [val, setVal] = useState('');
      return (
        <MessageInput
          value={val}
          onChange={setVal}
          onSubmit={onSubmit}
          onStop={vi.fn()}
          isStreaming={false}
        />
      );
    }

    render(<Harness />);

    const langSelect = screen.getByLabelText('Voice recognition language') as HTMLSelectElement;
    expect(langSelect.value).toBe('en-IN');
    fireEvent.change(langSelect, { target: { value: 'hi-IN' } });
    expect(langSelect.value).toBe('hi-IN');

    const autoSendCheckbox = screen.getByRole('checkbox', { name: /auto-send/i });
    expect(autoSendCheckbox).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Start voice input' }));
    expect(instances).toHaveLength(1);
    expect(instances[0]!.lang).toBe('hi-IN');
    expect(instances[0]!.start).toHaveBeenCalledTimes(1);

    act(() => {
      instances[0]!.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: {
            isFinal: true,
            length: 1,
            0: { transcript: 'kal 5 baje milk lana add kar' },
          },
        },
      });
    });

    const input = screen.getByLabelText('Message the agent') as HTMLInputElement;
    expect(input.value).toBe('kal 5 baje milk lana add kar');
    expect(onSubmit).not.toHaveBeenCalled();

    // Stop current listening session cleanly
    act(() => {
      instances[0]!.onend?.();
    });

    // Enable auto-send and verify final speech triggers onSubmit
    fireEvent.click(autoSendCheckbox);
    expect(autoSendCheckbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Start voice input' }));
    expect(instances).toHaveLength(2);
    act(() => {
      instances[1]!.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: {
            isFinal: true,
            length: 1,
            0: { transcript: 'Add task call mom' },
          },
        },
      });
    });

    expect(onSubmit).toHaveBeenCalledWith('Add task call mom');
  });

  it('speaks assistant replies aloud when Speak toggle is enabled (FR-VOICE-003)', () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      constructor(text: string) {
        this.text = text;
      }
    }

    const win = window as unknown as WindowSpeechStub;
    win.speechSynthesis = { speak: speakMock, cancel: cancelMock };
    win.SpeechSynthesisUtterance = FakeUtterance;

    mockChatState = {
      status: 'streaming',
      error: undefined,
      messages: [
        {
          id: 'u-1',
          role: 'user',
          parts: [{ type: 'text', text: 'Add task buy milk' }],
        },
      ],
    };

    const { rerender } = render(<ChatPanel />);

    const speakToggle = screen.getByRole('button', { name: /speak replies aloud/i });
    expect(speakToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(speakToggle);
    expect(speakToggle).toHaveAttribute('aria-pressed', 'true');

    mockChatState = {
      status: 'ready',
      error: undefined,
      messages: [
        ...mockChatState.messages,
        {
          id: 'a-1',
          role: 'assistant',
          parts: [{ type: 'text', text: 'Added "buy milk" to your tasks.' }],
        },
      ],
    };
    rerender(<ChatPanel />);

    expect(speakMock).toHaveBeenCalledTimes(1);
    const spokenArg = speakMock.mock.calls[0]?.[0] as FakeUtterance;
    expect(spokenArg.text).toBe('Added "buy milk" to your tasks.');
    expect(spokenArg.lang).toBe('en-IN');
  });
});
