import { NextRequest } from 'next/server';
import { simulateReadableStream, type UIMessage } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLanguageModel } from '@/agent/model';
import { buildSystemPrompt } from '@/agent/prompts';
import { streamChatReply } from '@/agent/run-agent';
import { POST as chatRoute } from '@/app/api/chat/route';
import { resetEnvCacheForTests } from '@/lib/env';
import { ModelUnavailableError } from '@/lib/errors';
import { conversationService } from '@/services/conversation.service';

function setBaseEnv(overrides: Record<string, string> = {}) {
  vi.stubEnv('DATABASE_URL', 'postgres://postgres:password@localhost:5432/todoagent_dev');
  vi.stubEnv('AI_PROVIDER', 'google');
  vi.stubEnv('AI_MODEL', 'gemini-3.8-flash');
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-google-key');
  vi.stubEnv('OPENAI_API_KEY', 'sk-test-placeholder');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('APP_TIMEZONE', 'Asia/Kolkata');
  vi.stubEnv('MAX_HISTORY_MESSAGES', '30');
  vi.stubEnv('MAX_OUTPUT_TOKENS', '512');

  for (const [k, v] of Object.entries(overrides)) {
    vi.stubEnv(k, v);
  }
  resetEnvCacheForTests();
}

function makeUserMessage(id: string, text: string): UIMessage {
  return {
    id,
    role: 'user',
    parts: [{ type: 'text', text }],
  };
}

describe('Phase 2 agent model integration (FR-AGENT-001, 006, 008, 011, 012)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetEnvCacheForTests();
  });

  it('includes current date, time, and APP_TIMEZONE in system prompt (FR-AGENT-006)', () => {
    const prompt = buildSystemPrompt({
      now: new Date('2026-12-15T12:00:00.000Z'),
      timezone: 'Asia/Kolkata',
    });

    expect(prompt).toContain('Asia/Kolkata');
    expect(prompt).toContain('2026-12-15');
    expect(prompt).toContain('17:30:00');
  });

  it('resolves provider from env vars and fails cleanly when key or model is missing (FR-AGENT-008, FR-AGENT-011)', () => {
    setBaseEnv({
      AI_PROVIDER: 'google',
      AI_MODEL: 'gemini-3.8-flash',
      GOOGLE_GENERATIVE_AI_API_KEY: 'test-google-key',
    });
    const googleModel = getLanguageModel();
    expect(typeof googleModel).toBe('object');

    setBaseEnv({ AI_PROVIDER: 'openai', AI_MODEL: 'gpt-4.1-mini', OPENAI_API_KEY: 'sk-test' });
    const openaiModel = getLanguageModel();
    expect(typeof openaiModel).toBe('object');

    setBaseEnv({
      AI_PROVIDER: 'anthropic',
      AI_MODEL: 'claude-haiku-4-5-20251001',
      ANTHROPIC_API_KEY: 'sk-ant-test',
    });
    const anthropicModel = getLanguageModel();
    expect(typeof anthropicModel).toBe('object');

    setBaseEnv({ AI_PROVIDER: 'google', AI_MODEL: '' });
    expect(() => getLanguageModel()).toThrow(ModelUnavailableError);

    setBaseEnv({
      AI_PROVIDER: 'google',
      AI_MODEL: 'gemini-3.8-flash',
      GOOGLE_GENERATIVE_AI_API_KEY: '',
    });
    expect(() => getLanguageModel()).toThrow(ModelUnavailableError);
  });

  it('streams UI message chunks from mocked model and enforces history & token limits (FR-AGENT-001, FR-AGENT-012)', async () => {
    setBaseEnv({ MAX_HISTORY_MESSAGES: '2', MAX_OUTPUT_TOKENS: '256' });

    const mockModel = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start', id: 'text-1' },
            { type: 'text-delta', id: 'text-1', delta: 'Hello from ' },
            { type: 'text-delta', id: 'text-1', delta: 'Todo!' },
            { type: 'text-end', id: 'text-1' },
            {
              type: 'finish',
              finishReason: { unified: 'stop', raw: 'stop' },
              usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 4, text: 4, reasoning: 0 },
              },
            },
          ],
        }),
      }),
    });

    const messages: UIMessage[] = [
      makeUserMessage('m1', 'First old message'),
      makeUserMessage('m2', 'Second message'),
      makeUserMessage('m3', 'Latest message'),
    ];

    const response = await streamChatReply({
      messages,
      requestId: 'req-chat-1',
      userId: 'local-user',
      modelOverride: mockModel,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe('req-chat-1');
    const body = await response.text();
    expect(body).toContain('Hello from ');
    expect(body).toContain('Todo!');

    expect(mockModel.doStreamCalls).toHaveLength(1);
    const call = mockModel.doStreamCalls[0];
    expect(call?.maxOutputTokens).toBe(256);
    // System prompt + last 2 user messages only (MAX_HISTORY_MESSAGES = 2)
    const userPromptMsgs = call?.prompt.filter((m) => m.role === 'user') ?? [];
    expect(userPromptMsgs).toHaveLength(2);
  });

  it('sanitizes stream errors so provider secrets or raw errors are never sent to client (FR-AGENT-011)', async () => {
    setBaseEnv();

    const failingModel = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            {
              type: 'error',
              error: new Error('Invalid API key: sk-proj-SECRET-DO-NOT-LEAK'),
            },
          ],
        }),
      }),
    });

    const response = await streamChatReply({
      messages: [makeUserMessage('m1', 'Hi')],
      requestId: 'req-err-1',
      userId: 'local-user',
      modelOverride: failingModel,
    });

    const body = await response.text();
    expect(body).not.toContain('sk-proj-SECRET-DO-NOT-LEAK');
    expect(body).toContain('The assistant is currently unavailable');
  });

  it('returns 400 VALIDATION_ERROR on invalid chat payload and 503 MODEL_UNAVAILABLE when key missing', async () => {
    setBaseEnv({ GOOGLE_GENERATIVE_AI_API_KEY: '' });

    vi.spyOn(conversationService, 'ensureConversation').mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440099',
      userId: 'local-user',
      title: null,
      createdAt: '2026-12-15T12:00:00.000Z',
      updatedAt: '2026-12-15T12:00:00.000Z',
    });
    vi.spyOn(conversationService, 'appendMessage').mockResolvedValue({
      id: 'msg-1',
      conversationId: '550e8400-e29b-41d4-a716-446655440099',
      role: 'user',
      parts: [{ type: 'text', text: 'Hello' }],
      createdAt: '2026-12-15T12:00:00.000Z',
    });
    vi.spyOn(conversationService, 'getRecentUIMessages').mockResolvedValue([
      makeUserMessage('m1', 'Hello'),
    ]);

    const invalidReq = new NextRequest('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    });
    const badRes = await chatRoute(invalidReq);
    expect(badRes.status).toBe(400);
    expect(((await badRes.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const missingKeyReq = new NextRequest('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [makeUserMessage('m1', 'Hello')] }),
    });
    const unavailRes = await chatRoute(missingKeyReq);
    expect(unavailRes.status).toBe(503);
    const unavailBody = (await unavailRes.json()) as {
      error: { code: string; message: string };
    };
    expect(unavailBody.error.code).toBe('MODEL_UNAVAILABLE');
    expect(unavailBody.error.message).toBe(
      'The assistant is currently unavailable. Please try again.',
    );
  });
});
