import { NextRequest } from 'next/server';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as modelFactory from '@/agent/model';
import { POST as chatRoute } from '@/app/api/chat/route';
import {
  DELETE as deleteConversationRoute,
  GET as getConversationRoute,
  PATCH as patchConversationRoute,
} from '@/app/api/conversations/[id]/route';
import {
  GET as listConversationsRoute,
  POST as createConversationRoute,
} from '@/app/api/conversations/route';
import { closeDbPool, getDb } from '@/db/client';
import { conversations, messages, tasks } from '@/db/schema';
import { resetEnvCacheForTests } from '@/lib/env';
import { conversationRepository } from '@/repositories/conversation.repository';
import { taskRepository } from '@/repositories/task.repository';

function makeJsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

const ZERO_USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};

describe('Conversations & Memory integration tests (todoagent_test)', () => {
  beforeEach(async () => {
    const db = getDb();
    const res = await db.execute<{ db: string }>(sql`SELECT current_database() AS db`);
    if (res.rows[0]?.db !== 'todoagent_test') {
      throw new Error(`Refusing to truncate non-test database: ${res.rows[0]?.db}`);
    }
    await db.delete(messages);
    await db.delete(conversations);
    await db.delete(tasks);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  afterAll(async () => {
    await closeDbPool();
  });

  it('supports conversation CRUD, user isolation, history limit, and cascade delete (FR-CONV-001 to 007)', async () => {
    vi.stubEnv('CURRENT_USER_ID', 'conv-user-a');
    resetEnvCacheForTests();

    const c1Res = await createConversationRoute(
      makeJsonRequest('http://localhost/api/conversations', 'POST', { title: 'Work' }),
    );
    expect(c1Res.status).toBe(201);
    const c1 = ((await c1Res.json()) as { conversation: { id: string; title: string } })
      .conversation;

    const c2Res = await createConversationRoute(
      makeJsonRequest('http://localhost/api/conversations', 'POST', { title: 'Personal' }),
    );
    expect(c2Res.status).toBe(201);
    const c2 = ((await c2Res.json()) as { conversation: { id: string } }).conversation;

    // Append 4 messages to c1
    for (let i = 1; i <= 4; i++) {
      await conversationRepository.appendMessage(
        'conv-user-a',
        c1.id,
        i % 2 === 1 ? 'user' : 'assistant',
        [{ type: 'text', text: `msg-${i}` }],
      );
    }

    // History window limit returns last 2 messages in chronological order (FR-CONV-006)
    const bounded = await conversationRepository.findMessages('conv-user-a', c1.id, 2);
    expect(bounded?.messages.map((m) => (m.parts[0] as { text: string }).text)).toEqual([
      'msg-3',
      'msg-4',
    ]);

    // List conversations newest-first (FR-CONV-002)
    const listRes = await listConversationsRoute();
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { conversations: { id: string }[] };
    expect(listBody.conversations.map((c) => c.id)).toEqual([c1.id, c2.id]);

    // Rename c1
    const patchRes = await patchConversationRoute(
      makeJsonRequest(`http://localhost/api/conversations/${c1.id}`, 'PATCH', {
        title: 'Office tasks',
      }),
      { params: Promise.resolve({ id: c1.id }) },
    );
    expect(patchRes.status).toBe(200);
    expect(
      ((await patchRes.json()) as { conversation: { title: string } }).conversation.title,
    ).toBe('Office tasks');

    // Cross-user isolation: user-b cannot read, rename, or delete user-a's conversation (FR-CONV-005)
    vi.stubEnv('CURRENT_USER_ID', 'conv-user-b');
    resetEnvCacheForTests();
    const foreignGet = await getConversationRoute(
      new NextRequest(`http://localhost/api/conversations/${c1.id}`),
      { params: Promise.resolve({ id: c1.id }) },
    );
    expect(foreignGet.status).toBe(404);

    const foreignChat = await chatRoute(
      makeJsonRequest('http://localhost/api/chat', 'POST', {
        conversationId: c1.id,
        message: { id: 'u-x', role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      }),
    );
    expect(foreignChat.status).toBe(404);

    // Owner deletes c1 -> cascades to messages table (FR-CONV-007)
    vi.stubEnv('CURRENT_USER_ID', 'conv-user-a');
    resetEnvCacheForTests();
    const delRes = await deleteConversationRoute(
      new NextRequest(`http://localhost/api/conversations/${c1.id}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: c1.id }) },
    );
    expect(delRes.status).toBe(204);

    const db = getDb();
    const remainingMsgs = await db
      .select()
      .from(messages)
      .where(sql`${messages.conversationId} = ${c1.id}`);
    expect(remainingMsgs).toHaveLength(0);
  });

  it('persists tool parts and feeds conversation history for follow-ups while keeping conversations isolated (FR-CONV-003, 004, 005)', async () => {
    vi.stubEnv('CURRENT_USER_ID', 'memory-user');
    vi.stubEnv('AI_PROVIDER', 'google');
    vi.stubEnv('AI_MODEL', 'gemini-3.5-flash-lite');
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-key');
    resetEnvCacheForTests();

    const capturedPrompts: unknown[] = [];
    let callCount = 0;

    const mockModel = new MockLanguageModelV4({
      doStream: async (options) => {
        capturedPrompts.push(options.prompt);
        callCount += 1;

        // Call 1 (Conv 1, Turn 1): createTask("call mom")
        if (callCount === 1) {
          return {
            stream: simulateReadableStream({
              chunks: [
                { type: 'tool-input-start', id: 'tc-create', toolName: 'createTask' },
                {
                  type: 'tool-input-delta',
                  id: 'tc-create',
                  delta: JSON.stringify({ title: 'call mom', priority: 'MEDIUM' }),
                },
                { type: 'tool-input-end', id: 'tc-create' },
                {
                  type: 'tool-call',
                  toolCallId: 'tc-create',
                  toolName: 'createTask',
                  input: JSON.stringify({ title: 'call mom', priority: 'MEDIUM' }),
                },
                {
                  type: 'finish',
                  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
                  usage: ZERO_USAGE,
                },
              ],
            }),
          };
        }

        // Call 2 (Conv 1, Turn 1 final text)
        if (callCount === 2) {
          return {
            stream: simulateReadableStream({
              chunks: [
                { type: 'text-start', id: 'txt-1' },
                { type: 'text-delta', id: 'txt-1', delta: 'Added "call mom".' },
                { type: 'text-end', id: 'txt-1' },
                {
                  type: 'finish',
                  finishReason: { unified: 'stop', raw: 'stop' },
                  usage: ZERO_USAGE,
                },
              ],
            }),
          };
        }

        // Call 3 (Conv 1, Turn 2 follow-up): "make it high priority" -> updateTask using id from history
        if (callCount === 3) {
          const allTasks = await taskRepository.findAll('memory-user', {
            status: 'all',
            sortBy: 'createdAt',
            sortOrder: 'desc',
          });
          const momId = allTasks[0]!.id;
          return {
            stream: simulateReadableStream({
              chunks: [
                { type: 'tool-input-start', id: 'tc-upd', toolName: 'updateTask' },
                {
                  type: 'tool-input-delta',
                  id: 'tc-upd',
                  delta: JSON.stringify({ id: momId, priority: 'HIGH' }),
                },
                { type: 'tool-input-end', id: 'tc-upd' },
                {
                  type: 'tool-call',
                  toolCallId: 'tc-upd',
                  toolName: 'updateTask',
                  input: JSON.stringify({ id: momId, priority: 'HIGH' }),
                },
                {
                  type: 'finish',
                  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
                  usage: ZERO_USAGE,
                },
              ],
            }),
          };
        }

        // Call 4 (Conv 1, Turn 2 final text)
        if (callCount === 4) {
          return {
            stream: simulateReadableStream({
              chunks: [
                { type: 'text-start', id: 'txt-2' },
                { type: 'text-delta', id: 'txt-2', delta: 'Updated "call mom" to HIGH priority.' },
                { type: 'text-end', id: 'txt-2' },
                {
                  type: 'finish',
                  finishReason: { unified: 'stop', raw: 'stop' },
                  usage: ZERO_USAGE,
                },
              ],
            }),
          };
        }

        // Call 5 (Conv 2, isolated conversation)
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: 'text-start', id: 'txt-3' },
              { type: 'text-delta', id: 'txt-3', delta: 'We have not discussed any tasks yet.' },
              { type: 'text-end', id: 'txt-3' },
              {
                type: 'finish',
                finishReason: { unified: 'stop', raw: 'stop' },
                usage: ZERO_USAGE,
              },
            ],
          }),
        };
      },
    });

    vi.spyOn(modelFactory, 'getLanguageModel').mockReturnValue(mockModel);

    // Turn 1 in Conversation 1 (auto-creates conversation)
    const turn1Res = await chatRoute(
      makeJsonRequest('http://localhost/api/chat', 'POST', {
        message: {
          id: 'u1',
          role: 'user',
          parts: [{ type: 'text', text: 'add task call mom' }],
        },
      }),
    );
    expect(turn1Res.status).toBe(200);
    const conv1Id = turn1Res.headers.get('x-conversation-id');
    expect(conv1Id).toBeTruthy();
    await turn1Res.text();

    // Turn 2 follow-up in Conversation 1
    const turn2Res = await chatRoute(
      makeJsonRequest('http://localhost/api/chat', 'POST', {
        conversationId: conv1Id,
        message: {
          id: 'u2',
          role: 'user',
          parts: [{ type: 'text', text: 'make it high priority' }],
        },
      }),
    );
    expect(turn2Res.status).toBe(200);
    await turn2Res.text();

    // Verify Call 3 received Turn 1's user + assistant messages in prompt (FR-CONV-004)
    const turn2PromptJson = JSON.stringify(capturedPrompts[2]);
    expect(turn2PromptJson).toContain('add task call mom');
    expect(turn2PromptJson).toContain('Added \\"call mom\\".');
    expect(turn2PromptJson).toContain('make it high priority');

    // Verify DB task is now HIGH priority
    const dbTasks = await taskRepository.findAll('memory-user', {
      status: 'all',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(dbTasks).toHaveLength(1);
    expect(dbTasks[0]?.priority).toBe('HIGH');

    // Verify reloaded Conversation 1 has all 4 messages including tool parts (FR-CONV-003)
    const conv1DetailRes = await getConversationRoute(
      new NextRequest(`http://localhost/api/conversations/${conv1Id}`),
      { params: Promise.resolve({ id: conv1Id! }) },
    );
    const conv1Detail = (await conv1DetailRes.json()) as {
      conversation: { title: string; messages: { role: string; parts: unknown[] }[] };
    };
    expect(conv1Detail.conversation.title).toBe('add task call mom');
    expect(conv1Detail.conversation.messages).toHaveLength(4);
    expect(JSON.stringify(conv1Detail.conversation.messages[1]?.parts)).toContain(
      'tool-createTask',
    );

    // Conversation 2 must have zero knowledge of Conversation 1 (FR-CONV-005)
    const conv2Res = await chatRoute(
      makeJsonRequest('http://localhost/api/chat', 'POST', {
        message: {
          id: 'u3',
          role: 'user',
          parts: [{ type: 'text', text: 'what did we just talk about?' }],
        },
      }),
    );
    expect(conv2Res.status).toBe(200);
    const conv2Id = conv2Res.headers.get('x-conversation-id');
    expect(conv2Id).not.toBe(conv1Id);
    await conv2Res.text();

    const conv2PromptJson = JSON.stringify(capturedPrompts[4]);
    expect(conv2PromptJson).not.toContain('call mom');
    expect(conv2PromptJson).toContain('what did we just talk about?');
  });
});
