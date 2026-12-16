import fs from 'node:fs';
import path from 'node:path';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { AgentContext } from '@/agent/context';
import { runAgentTurn, streamChatReply } from '@/agent/run-agent';
import { buildTaskTools, type TaskToolSet } from '@/agent/tools';
import { resetEnvCacheForTests } from '@/lib/env';
import { NotFoundError } from '@/lib/errors';
import { taskService } from '@/services/task.service';
import { confirmationService } from '@/services/confirmation.service';
import type { TaskDTO } from '@/validation/task.schema';

const TASK_ID_1 = '550e8400-e29b-41d4-a716-446655440001';
const TASK_ID_2 = '550e8400-e29b-41d4-a716-446655440002';

function makeTask(overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id: TASK_ID_1,
    userId: 'user-1',
    title: 'Buy milk',
    description: null,
    completed: false,
    dueDate: '2026-12-16T11:30:00.000Z',
    priority: 'MEDIUM',
    createdAt: '2026-12-15T12:00:00.000Z',
    updatedAt: '2026-12-15T12:00:00.000Z',
    ...overrides,
  };
}

function makeCtx(userId = 'user-1'): AgentContext {
  return {
    userId,
    now: new Date('2026-12-15T12:00:00.000Z'),
    timezone: 'Asia/Kolkata',
  };
}

type ExecOpts = Parameters<NonNullable<TaskToolSet['createTask']['execute']>>[1];

const dummyExecOptions: ExecOpts = {
  toolCallId: 'tc-1',
  messages: [],
  context: undefined as unknown as ExecOpts['context'],
};

const ZERO_USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};

function setAgentEnv(overrides: Record<string, string> = {}) {
  vi.stubEnv('DATABASE_URL', 'postgres://postgres:password@localhost:5432/todoagent_dev');
  vi.stubEnv('AI_PROVIDER', 'google');
  vi.stubEnv('AI_MODEL', 'gemini-3.5-flash-lite');
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-key');
  vi.stubEnv('APP_TIMEZONE', 'Asia/Kolkata');
  vi.stubEnv('MAX_AGENT_STEPS', '8');
  vi.stubEnv('MAX_OUTPUT_TOKENS', '512');
  for (const [k, v] of Object.entries(overrides)) {
    vi.stubEnv(k, v);
  }
  resetEnvCacheForTests();
}

describe('Phase 3 tools & architecture checks (FR-AGENT-002, 007, FR-TOOL-001 to 003, FR-SAFE-006)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  it('exposes exactly the 7 task tools and never puts userId in any schema', () => {
    const tools = buildTaskTools(makeCtx('secret-user-id'));
    const names = Object.keys(tools).sort();

    expect(names).toEqual([
      'completeTask',
      'createTask',
      'deleteTask',
      'getAllTasks',
      'getPendingTasks',
      'getTaskById',
      'updateTask',
    ]);

    for (const [name, toolDef] of Object.entries(tools)) {
      const jsonSchema = z.toJSONSchema(toolDef.inputSchema as z.ZodType);
      const serialized = JSON.stringify(jsonSchema);
      expect(serialized, `Tool ${name} must not expose userId`).not.toContain('userId');
      expect(serialized, `Tool ${name} must not expose user_id`).not.toContain('user_id');
    }
  });

  it('verifies no tool module imports repositories or db directly (FR-TOOL-003)', () => {
    const toolsDir = path.resolve(process.cwd(), 'src/agent/tools');
    const files = fs.readdirSync(toolsDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(8);

    for (const file of files) {
      const content = fs.readFileSync(path.join(toolsDir, file), 'utf8');
      expect(content, `${file} must not import repositories`).not.toMatch(/repositories/);
      expect(content, `${file} must not import db`).not.toMatch(/@\/db/);
    }
  });

  it('executes each of the 7 tools directly with ok/fail envelopes and injected userId', async () => {
    const tools = buildTaskTools(makeCtx('injected-user'));
    const task = makeTask({ userId: 'injected-user' });

    const createSpy = vi.spyOn(taskService, 'create').mockResolvedValue(task);
    const listSpy = vi.spyOn(taskService, 'list').mockResolvedValue([task]);
    const getSpy = vi.spyOn(taskService, 'getById').mockResolvedValue(task);
    const updateSpy = vi
      .spyOn(taskService, 'update')
      .mockResolvedValue(makeTask({ title: 'Buy oat milk' }));
    const deleteSpy = vi.spyOn(taskService, 'delete').mockResolvedValue(undefined);
    const confirmSpy = vi
      .spyOn(confirmationService, 'createDeleteTaskConfirmation')
      .mockResolvedValue({
        status: 'confirmation_required',
        confirmationId: 'conf-1',
        actionType: 'DELETE_TASK',
        taskId: TASK_ID_1,
        title: 'Buy milk',
        summary: 'Delete "Buy milk"',
        expiresAt: '2026-12-15T12:10:00.000Z',
      });
    const completeSpy = vi
      .spyOn(taskService, 'complete')
      .mockResolvedValue(makeTask({ completed: true }));
    const pendingSpy = vi.spyOn(taskService, 'getPending').mockResolvedValue([task]);

    // 1. createTask
    const rCreate = await tools.createTask.execute!(
      { title: 'Buy milk', priority: 'MEDIUM' },
      dummyExecOptions,
    );
    expect(rCreate).toEqual({ ok: true, data: task });
    expect(createSpy).toHaveBeenCalledWith(
      'injected-user',
      expect.objectContaining({ title: 'Buy milk' }),
    );

    // Invalid args -> ok: false VALIDATION_ERROR (FR-SAFE-006)
    const rInvalidCreate = await tools.createTask.execute!(
      { title: '', priority: 'MEDIUM' },
      dummyExecOptions,
    );
    expect(rInvalidCreate).toEqual({
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Title is required' },
    });

    // 2. getAllTasks
    const rList = await tools.getAllTasks.execute!(
      { status: 'pending', search: 'milk' },
      dummyExecOptions,
    );
    expect(rList).toEqual({ ok: true, data: { tasks: [task], count: 1 } });
    expect(listSpy).toHaveBeenCalledWith(
      'injected-user',
      expect.objectContaining({ status: 'pending', q: 'milk' }),
    );

    // 3. getTaskById
    const rGet = await tools.getTaskById.execute!({ id: TASK_ID_1 }, dummyExecOptions);
    expect(rGet).toEqual({ ok: true, data: task });
    expect(getSpy).toHaveBeenCalledWith('injected-user', TASK_ID_1);

    // 4. updateTask
    const rUpdate = await tools.updateTask.execute!(
      { id: TASK_ID_1, title: 'Buy oat milk' },
      dummyExecOptions,
    );
    expect(rUpdate).toEqual({
      ok: true,
      data: expect.objectContaining({ title: 'Buy oat milk' }),
    });
    expect(updateSpy).toHaveBeenCalledWith('injected-user', TASK_ID_1, { title: 'Buy oat milk' });

    // 5. deleteTask -> confirmation_required, never calls taskService.delete
    const rDelete = await tools.deleteTask.execute!({ id: TASK_ID_1 }, dummyExecOptions);
    expect(rDelete).toEqual({
      ok: true,
      data: expect.objectContaining({
        status: 'confirmation_required',
        taskId: TASK_ID_1,
        title: 'Buy milk',
      }),
    });
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(confirmSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'injected-user',
        taskId: TASK_ID_1,
      }),
    );

    // 6. completeTask
    const rComplete = await tools.completeTask.execute!({ id: TASK_ID_1 }, dummyExecOptions);
    expect(rComplete).toEqual({
      ok: true,
      data: expect.objectContaining({ completed: true }),
    });
    expect(completeSpy).toHaveBeenCalledWith('injected-user', TASK_ID_1);

    // 7. getPendingTasks
    const rPending = await tools.getPendingTasks.execute!({ limit: 5 }, dummyExecOptions);
    expect(rPending).toEqual({ ok: true, data: { tasks: [task], count: 1 } });
    expect(pendingSpy).toHaveBeenCalledWith('injected-user', 5);

    // Service NotFoundError -> ok: false NOT_FOUND (FR-TOOL-002)
    getSpy.mockRejectedValueOnce(new NotFoundError('Task not found'));
    const rNotFound = await tools.getTaskById.execute!({ id: TASK_ID_2 }, dummyExecOptions);
    expect(rNotFound).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Task not found' },
    });
  });
});

describe('Phase 3 mocked-model agent loop scenarios (FR-AGENT-003 to FR-AGENT-005)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  it('single tool scenario: "add task buy milk tomorrow 5pm"', async () => {
    setAgentEnv();
    const created = makeTask({
      title: 'Buy milk',
      dueDate: '2026-12-16T11:30:00.000Z',
    });
    const createSpy = vi.spyOn(taskService, 'create').mockResolvedValue(created);

    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-1',
                toolName: 'createTask',
                input: JSON.stringify({
                  title: 'Buy milk',
                  dueDate: '2026-12-16T17:00:00+05:30',
                  priority: 'MEDIUM',
                }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        return {
          content: [{ type: 'text', text: 'Added task "Buy milk" for tomorrow at 5:00 PM.' }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const result = await runAgentTurn({
      prompt: 'add task buy milk tomorrow 5pm',
      userId: 'user-1',
      modelOverride: mockModel,
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(result.steps).toHaveLength(2);
    expect(result.stoppedAtLimit).toBe(false);
    expect(result.text).toContain('Buy milk');
  });

  it('Hinglish scenario: "kal 5 baje milk lana add kar" creates task and replies in Hinglish (FR-AGENT-009)', async () => {
    setAgentEnv();
    const created = makeTask({
      title: 'milk lana',
      dueDate: '2026-12-16T11:30:00.000Z',
    });
    const createSpy = vi.spyOn(taskService, 'create').mockResolvedValue(created);

    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-hinglish-1',
                toolName: 'createTask',
                input: JSON.stringify({
                  title: 'milk lana',
                  dueDate: '2026-12-16T17:00:00+05:30',
                  priority: 'MEDIUM',
                }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        return {
          content: [
            {
              type: 'text',
              text: 'Kal shaam 5 baje ke liye "milk lana" task add kar diya gaya hai.',
            },
          ],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const result = await runAgentTurn({
      prompt: 'kal 5 baje milk lana add kar',
      userId: 'user-1',
      modelOverride: mockModel,
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(result.text).toContain('milk lana');
  });

  it('two sequential tools scenario: "complete the milk task" searches then completes (FR-AGENT-003)', async () => {
    setAgentEnv();
    const milkTask = makeTask({ id: TASK_ID_1, title: 'Buy milk' });
    const listSpy = vi.spyOn(taskService, 'list').mockResolvedValue([milkTask]);
    const completeSpy = vi
      .spyOn(taskService, 'complete')
      .mockResolvedValue({ ...milkTask, completed: true });

    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-search',
                toolName: 'getAllTasks',
                input: JSON.stringify({ search: 'milk', status: 'pending' }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        if (step === 2) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-complete',
                toolName: 'completeTask',
                input: JSON.stringify({ id: TASK_ID_1 }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        return {
          content: [{ type: 'text', text: 'Completed "Buy milk".' }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const result = await runAgentTurn({
      prompt: 'complete the milk task',
      userId: 'user-1',
      modelOverride: mockModel,
    });

    expect(listSpy).toHaveBeenCalledTimes(1);
    expect(completeSpy).toHaveBeenCalledWith('user-1', TASK_ID_1);
    expect(result.steps).toHaveLength(3);
    expect(result.text).toContain('Completed "Buy milk"');
  });

  it('parallel tools in one step: "complete tasks A and B" (FR-AGENT-004)', async () => {
    setAgentEnv();
    const completeSpy = vi
      .spyOn(taskService, 'complete')
      .mockImplementation(async (_u, id) => makeTask({ id, completed: true }));

    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-a',
                toolName: 'completeTask',
                input: JSON.stringify({ id: TASK_ID_1 }),
              },
              {
                type: 'tool-call',
                toolCallId: 'call-b',
                toolName: 'completeTask',
                input: JSON.stringify({ id: TASK_ID_2 }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        return {
          content: [{ type: 'text', text: 'Completed both tasks.' }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const result = await runAgentTurn({
      prompt: 'complete tasks A and B',
      userId: 'user-1',
      modelOverride: mockModel,
    });

    expect(completeSpy).toHaveBeenCalledTimes(2);
    expect(result.steps[0]?.toolCalls).toHaveLength(2);
    expect(result.steps[0]?.toolResults).toHaveLength(2);
  });

  it('feeds tool error envelope back to model so it can respond honestly (FR-TOOL-002)', async () => {
    setAgentEnv();
    vi.spyOn(taskService, 'complete').mockRejectedValue(new NotFoundError('Task not found'));

    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-missing',
                toolName: 'completeTask',
                input: JSON.stringify({ id: TASK_ID_1 }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage: ZERO_USAGE,
            warnings: [],
          };
        }
        return {
          content: [
            { type: 'text', text: 'I could not complete that task because it was not found.' },
          ],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const result = await runAgentTurn({
      prompt: 'complete missing task',
      userId: 'user-1',
      modelOverride: mockModel,
    });

    expect(result.steps[0]?.toolResults[0]?.output).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Task not found' },
    });
    expect(result.text).toContain('not found');
  });

  it('enforces MAX_AGENT_STEPS limit in both runAgentTurn and streamChatReply (FR-AGENT-005)', async () => {
    setAgentEnv({ MAX_AGENT_STEPS: '2' });
    vi.spyOn(taskService, 'getPending').mockResolvedValue([]);

    let genCalls = 0;
    const endlessGenerateModel = new MockLanguageModelV4({
      doGenerate: async () => {
        genCalls += 1;
        return {
          content: [
            {
              type: 'tool-call',
              toolCallId: `loop-${genCalls}`,
              toolName: 'getPendingTasks',
              input: JSON.stringify({}),
            },
          ],
          finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
          usage: ZERO_USAGE,
          warnings: [],
        };
      },
    });

    const turn = await runAgentTurn({
      prompt: 'keep checking pending tasks',
      userId: 'user-1',
      modelOverride: endlessGenerateModel,
    });

    expect(genCalls).toBe(2);
    expect(turn.steps).toHaveLength(2);
    expect(turn.stoppedAtLimit).toBe(true);
    expect(turn.text).toContain('I stopped after 2 steps');

    let streamCalls = 0;
    const endlessStreamModel = new MockLanguageModelV4({
      doStream: async () => {
        streamCalls += 1;
        const callId = `stream-loop-${streamCalls}`;
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: 'tool-input-start', id: callId, toolName: 'getPendingTasks' },
              { type: 'tool-input-delta', id: callId, delta: '{}' },
              { type: 'tool-input-end', id: callId },
              {
                type: 'tool-call',
                toolCallId: callId,
                toolName: 'getPendingTasks',
                input: '{}',
              },
              {
                type: 'finish',
                finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
                usage: ZERO_USAGE,
              },
            ],
          }),
        };
      },
    });

    const streamResponse = await streamChatReply({
      messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'loop' }] }],
      requestId: 'req-limit-1',
      userId: 'user-1',
      modelOverride: endlessStreamModel,
    });

    const streamBody = await streamResponse.text();
    expect(streamCalls).toBe(2);
    expect(streamBody).toContain('I stopped after 2 steps');
  });
});
