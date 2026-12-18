'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from 'ai';
import {
  Activity,
  AlertCircle,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import useSWR, { useSWRConfig } from 'swr';
import { Button } from '@/components/ui/Button';
import {
  createConversationApi,
  deleteConversationApi,
  fetchConversationDetail,
  fetchConversations,
  renameConversationApi,
} from '@/lib/api-client';
import { getClientEnv } from '@/lib/env';
import type { ConversationDTO, ConversationDetailDTO } from '@/validation/conversation.schema';
import { ConversationSidebar } from './ConversationSidebar';
import { MessageInput } from './MessageInput';
import { MessageList } from './MessageList';
import { TracePanel } from './TracePanel';
import { isSpeechSynthesisSupported, type VoiceLanguage } from './VoiceButton';

const subscribeNoop = () => () => undefined;

const MUTATING_TOOLS = new Set(['createTask', 'updateTask', 'completeTask']);
const ACTIVE_CONVERSATION_STORAGE_KEY = 'todo-active-conversation-id';

function isToolOutputSuccess(output: unknown): boolean {
  if (!output || typeof output !== 'object') return false;
  return (output as { ok?: unknown }).ok === true;
}

interface ChatSessionProps {
  conversationId: string;
  initialMessages: UIMessage[];
  pendingPrompt: string | null;
  onPendingPromptConsumed: () => void;
  onFinishConversationRefresh: () => void;
  voiceLanguage: VoiceLanguage;
  onVoiceLanguageChange: (lang: VoiceLanguage) => void;
  autoSend: boolean;
  onAutoSendChange: (next: boolean) => void;
  speakBack: boolean;
}

function extractMessageText(message: UIMessage): string {
  return message.parts
    .filter(
      (part): part is Extract<UIMessage['parts'][number], { type: 'text' }> => part.type === 'text',
    )
    .map((part) => part.text)
    .join(' ')
    .trim();
}

function ChatSession({
  conversationId,
  initialMessages,
  pendingPrompt,
  onPendingPromptConsumed,
  onFinishConversationRefresh,
  voiceLanguage,
  onVoiceLanguageChange,
  autoSend,
  onAutoSendChange,
  speakBack,
}: ChatSessionProps) {
  const [input, setInput] = useState('');
  const { mutate } = useSWRConfig();
  const revalidatedCallIdsRef = useRef<Set<string>>(new Set());
  const sentPendingRef = useRef(false);
  const wasStreamingRef = useRef(false);
  const lastSpokenIdRef = useRef<string | null>(null);

  const baseUrl = getClientEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `${baseUrl}/api/chat`,
      }),
    [baseUrl],
  );

  const { messages, sendMessage, status, stop, error, regenerate, clearError } = useChat({
    id: conversationId,
    messages: initialMessages,
    transport,
    onFinish: () => {
      onFinishConversationRefresh();
    },
  });

  const isStreaming = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    if (pendingPrompt && !sentPendingRef.current) {
      sentPendingRef.current = true;
      void sendMessage({ text: pendingPrompt });
      onPendingPromptConsumed();
    }
  }, [pendingPrompt, sendMessage, onPendingPromptConsumed]);

  // Auto-refresh the tasks panel after any successful mutating tool call (FR-CHAT-003).
  useEffect(() => {
    let shouldRevalidate = false;

    for (const message of messages) {
      for (const part of message.parts) {
        if (!isToolUIPart(part)) continue;
        const toolName = getToolName(part);
        if (!MUTATING_TOOLS.has(toolName)) continue;
        if (part.state !== 'output-available') continue;
        if (revalidatedCallIdsRef.current.has(part.toolCallId)) continue;

        if (isToolOutputSuccess(part.output)) {
          revalidatedCallIdsRef.current.add(part.toolCallId);
          shouldRevalidate = true;
        }
      }
    }

    if (shouldRevalidate) {
      void mutate((key) => typeof key === 'string' && key.startsWith('/api/tasks'));
    }
  }, [messages, mutate]);

  // Speak completed assistant replies when speak-back is enabled (FR-VOICE-003).
  useEffect(() => {
    const finishedTurn = wasStreamingRef.current && !isStreaming;
    wasStreamingRef.current = isStreaming;

    if (!finishedTurn || !speakBack || !isSpeechSynthesisSupported()) {
      return;
    }

    const latest = messages[messages.length - 1];
    if (!latest || latest.role !== 'assistant' || latest.id === lastSpokenIdRef.current) {
      return;
    }

    const spokenText = extractMessageText(latest);
    if (!spokenText) return;

    lastSpokenIdRef.current = latest.id;
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(spokenText);
    utterance.lang = voiceLanguage;
    window.speechSynthesis.speak(utterance);
  }, [isStreaming, messages, speakBack, voiceLanguage]);

  const handleStop = () => {
    stop();
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  };

  const handleSend = (text: string) => {
    if (error) clearError();
    void sendMessage({ text });
    setInput('');
  };

  const handleConfirmationResolved = (outcome: {
    status: 'CONFIRMED' | 'CANCELLED';
    summary: string;
  }) => {
    if (!isStreaming) {
      void sendMessage({
        text: `Confirmation outcome: ${outcome.summary}`,
      });
    }
  };

  return (
    <>
      <MessageList
        messages={messages}
        isStreaming={isStreaming}
        onQuickPrompt={handleSend}
        onConfirmationResolved={handleConfirmationResolved}
      />

      {error && (
        <div
          role="alert"
          className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger-subtle px-3 py-2 text-[13px] text-danger"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>The assistant is currently unavailable. Please try again.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void regenerate()}>
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      <MessageInput
        value={input}
        onChange={setInput}
        onSubmit={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        voiceLanguage={voiceLanguage}
        onVoiceLanguageChange={onVoiceLanguageChange}
        autoSend={autoSend}
        onAutoSendChange={onAutoSendChange}
      />
    </>
  );
}

interface ChatPanelProps {
  showSidebar?: boolean;
}

export function ChatPanel({ showSidebar = true }: ChatPanelProps) {
  const clientEnv = getClientEnv();
  const { mutate } = useSWRConfig();
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACTIVE_CONVERSATION_STORAGE_KEY);
  });
  const [activeView, setActiveView] = useState<'chat' | 'trace'>('chat');
  const [draftInput, setDraftInput] = useState('');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [creatingFromPrompt, setCreatingFromPrompt] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(
    clientEnv.NEXT_PUBLIC_VOICE_DEFAULT_LANG,
  );
  const [autoSend, setAutoSend] = useState(false);
  const [speakBack, setSpeakBack] = useState(false);

  const synthesisSupported = useSyncExternalStore(
    subscribeNoop,
    isSpeechSynthesisSupported,
    () => false,
  );

  useEffect(() => {
    if (!speakBack && isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  }, [speakBack]);

  useEffect(() => {
    return () => {
      if (isSpeechSynthesisSupported()) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const {
    data: conversations = [],
    isLoading: loadingList,
    mutate: mutateConversations,
  } = useSWR<ConversationDTO[]>('/api/conversations', fetchConversations);

  const effectiveId = useMemo(() => {
    if (activeId && conversations.some((c) => c.id === activeId)) {
      return activeId;
    }
    if (!loadingList && conversations.length > 0) {
      return conversations[0]!.id;
    }
    return null;
  }, [activeId, conversations, loadingList]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (effectiveId) {
      window.localStorage.setItem(ACTIVE_CONVERSATION_STORAGE_KEY, effectiveId);
    } else {
      window.localStorage.removeItem(ACTIVE_CONVERSATION_STORAGE_KEY);
    }
  }, [effectiveId]);

  const { data: detail, mutate: mutateDetail } = useSWR<ConversationDetailDTO>(
    effectiveId ? `/api/conversations/${effectiveId}` : null,
    fetchConversationDetail,
  );

  const loadedMessages: UIMessage[] = useMemo(() => {
    if (!detail || detail.id !== effectiveId) return [];
    return detail.messages.map((m) => ({
      id: m.id,
      role: m.role,
      parts: m.parts as UIMessage['parts'],
    }));
  }, [detail, effectiveId]);

  const handleCreateConversation = async () => {
    const created = await createConversationApi();
    setActiveId(created.id);
    setActiveView('chat');
    await mutateConversations();
  };

  const handleRenameConversation = async (id: string, title: string) => {
    await renameConversationApi(id, title);
    await mutateConversations();
  };

  const handleDeleteConversation = async (id: string) => {
    await deleteConversationApi(id);
    if (activeId === id) {
      setActiveId(null);
    }
    await mutateConversations();
  };

  const handleDraftSend = async (text: string) => {
    setCreatingFromPrompt(true);
    try {
      const created = await createConversationApi();
      setPendingPrompt(text);
      setDraftInput('');
      setActiveId(created.id);
      await mutateConversations();
    } finally {
      setCreatingFromPrompt(false);
    }
  };

  return (
    <div
      className={
        showSidebar ? 'grid grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]' : 'flex flex-col'
      }
    >
      {showSidebar && (
        <ConversationSidebar
          conversations={conversations}
          activeId={effectiveId}
          loading={loadingList}
          onSelect={(id) => setActiveId(id)}
          onCreate={handleCreateConversation}
          onRename={handleRenameConversation}
          onDelete={handleDeleteConversation}
        />
      )}

      <section
        aria-label="Agent chat"
        className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--elev-2)] lg:h-[calc(100vh-120px)] lg:min-h-[540px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line-subtle bg-sunken/30 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-agent-border bg-agent-subtle text-agent">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold leading-5 text-ink">
                {detail?.title ?? 'Todo AI Chat'}
              </h2>
              <p className="text-[12px] leading-4 text-ink-3">Persistent task assistant</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {clientEnv.NEXT_PUBLIC_ENABLE_VOICE && (
              <Button
                variant={speakBack ? 'agent' : 'ghost'}
                size="sm"
                disabled={!synthesisSupported}
                onClick={() => setSpeakBack((prev) => !prev)}
                aria-pressed={speakBack}
                aria-label={
                  !synthesisSupported
                    ? 'Speak replies unavailable in this browser'
                    : speakBack
                      ? 'Disable spoken replies'
                      : 'Speak replies aloud'
                }
                title={
                  !synthesisSupported
                    ? 'Speech synthesis is not supported in this browser'
                    : speakBack
                      ? 'Speaking replies enabled'
                      : 'Read assistant replies aloud'
                }
              >
                {speakBack ? (
                  <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Speak</span>
              </Button>
            )}

            <div
              role="tablist"
              aria-label="Chat or trace view"
              className="inline-flex shrink-0 rounded-lg border border-line-subtle bg-sunken p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'chat'}
                onClick={() => setActiveView('chat')}
                className={[
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-all',
                  activeView === 'chat'
                    ? 'bg-surface text-ink shadow-[var(--elev-1)]'
                    : 'text-ink-2 hover:text-ink',
                ].join(' ')}
              >
                <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Chat</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'trace'}
                onClick={() => setActiveView('trace')}
                className={[
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-all',
                  activeView === 'trace'
                    ? 'bg-surface text-ink shadow-[var(--elev-1)]'
                    : 'text-ink-2 hover:text-ink',
                ].join(' ')}
              >
                <Activity className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Trace</span>
              </button>
            </div>
          </div>
        </div>

        {activeView === 'trace' ? (
          <TracePanel conversationId={effectiveId} />
        ) : effectiveId && detail ? (
          <ChatSession
            key={effectiveId}
            conversationId={effectiveId}
            initialMessages={loadedMessages}
            pendingPrompt={pendingPrompt}
            onPendingPromptConsumed={() => setPendingPrompt(null)}
            onFinishConversationRefresh={() => {
              void mutateConversations();
              void mutateDetail();
              void mutate(`/api/conversations/${effectiveId}/trace`);
            }}
            voiceLanguage={voiceLanguage}
            onVoiceLanguageChange={setVoiceLanguage}
            autoSend={autoSend}
            onAutoSendChange={setAutoSend}
            speakBack={speakBack}
          />
        ) : (
          <>
            <MessageList
              messages={[]}
              onQuickPrompt={(prompt) => {
                void handleDraftSend(prompt);
              }}
            />
            <MessageInput
              value={draftInput}
              onChange={setDraftInput}
              onSubmit={(text) => {
                void handleDraftSend(text);
              }}
              onStop={() => undefined}
              isStreaming={creatingFromPrompt}
              voiceLanguage={voiceLanguage}
              onVoiceLanguageChange={setVoiceLanguage}
              autoSend={autoSend}
              onAutoSendChange={setAutoSend}
            />
          </>
        )}
      </section>
    </div>
  );
}
