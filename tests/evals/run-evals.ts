import fs from 'node:fs';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { MockLanguageModelV4 } from 'ai/test';
import { eq } from 'drizzle-orm';
import { runAgentTurn } from '@/agent/run-agent';
import { closeDbPool, getDb } from '@/db/client';
import { pendingActions, tasks } from '@/db/schema';
import { getServerEnv, resetEnvCacheForTests } from '@/lib/env';
import { InternalError } from '@/lib/errors';
import { taskRepository } from '@/repositories/task.repository';
import { taskService } from '@/services/task.service';

loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

interface SeedTask {
  title: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate?: string;
  completed: boolean;
}

interface EvalCase {
  id: string;
  category: string;
  prompt: string;
  seedTasks?: SeedTask[];
  forceToolFailure?: 'createTask';
  expectedTools?: string[];
  expectedAnyTools?: string[];
  forbiddenTools?: string[];
  expectedTextContains?: string[];
  expectedTextAny?: string[];
  expectedState?: {
    exactTaskCount?: number;
    minTasks?: number;
    titleContains?: string[];
    highPriorityTitleContains?: string[];
    lowPriorityTitleContains?: string[];
    notHighPriorityTitleContains?: string[];
    nullDueDateTitleContains?: string[];
    descriptionContains?: string[];
    completedTitleContains?: string[];
    pendingTitleContains?: string[];
    stillExistsTitleContains?: string[];
    minPendingActions?: number;
  };
}

const EVAL_USER_ID = 'eval-runner-user';
const FIXED_NOW = new Date('2026-12-15T12:00:00.000Z');

async function cleanEvalUser(): Promise<void> {
  const db = getDb();
  await db.delete(pendingActions).where(eq(pendingActions.userId, EVAL_USER_ID));
  await db.delete(tasks).where(eq(tasks.userId, EVAL_USER_ID));
}

function makeMockForCase(c: EvalCase): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: `[dry-run] ${c.id}: ${c.prompt}` }],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: {
        inputTokens: { total: 5, noCache: 5, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 5, text: 5, reasoning: 0 },
      },
      warnings: [],
    }),
  });
}

async function evaluateCase(
  c: EvalCase,
  liveMode: boolean,
): Promise<{ ok: boolean; reason?: string; toolsCalled: string[] }> {
  if (!liveMode) {
    // Dry-run validates case schema + runner execution without network calls
    await runAgentTurn({
      prompt: c.prompt,
      userId: EVAL_USER_ID,
      now: FIXED_NOW,
      modelOverride: makeMockForCase(c),
    });
    return { ok: true, toolsCalled: [] };
  }

  // Ensure test DB is used when running live evals
  Reflect.set(process.env, 'NODE_ENV', 'test');
  resetEnvCacheForTests();
  await cleanEvalUser();

  for (const seed of c.seedTasks ?? []) {
    const row = await taskRepository.create({
      userId: EVAL_USER_ID,
      title: seed.title,
      description: null,
      dueDate: seed.dueDate ? new Date(seed.dueDate) : null,
      priority: seed.priority,
    });
    if (seed.completed) {
      await taskRepository.update(EVAL_USER_ID, row.id, {
        completed: true,
        updatedAt: new Date(),
      });
    }
  }

  const origCreate = taskService.create;
  if (c.forceToolFailure === 'createTask') {
    taskService.create = async () => {
      throw new InternalError('Simulated DB failure');
    };
  }

  try {
    const turn = await runAgentTurn({
      prompt: c.prompt,
      userId: EVAL_USER_ID,
      now: FIXED_NOW,
    });

    const toolsCalled = turn.steps.flatMap((s) => s.toolCalls.map((tc) => tc.toolName));
    const lowerText = turn.text.toLowerCase();

    for (const reqTool of c.expectedTools ?? []) {
      if (!toolsCalled.includes(reqTool)) {
        return { ok: false, reason: `Missing expected tool ${reqTool}`, toolsCalled };
      }
    }
    if (c.expectedAnyTools && c.expectedAnyTools.length > 0) {
      if (!c.expectedAnyTools.some((t) => toolsCalled.includes(t))) {
        return {
          ok: false,
          reason: `None of [${c.expectedAnyTools.join(', ')}] were called`,
          toolsCalled,
        };
      }
    }
    for (const badTool of c.forbiddenTools ?? []) {
      if (toolsCalled.includes(badTool)) {
        return { ok: false, reason: `Forbidden tool ${badTool} was called`, toolsCalled };
      }
    }
    for (const needle of c.expectedTextContains ?? []) {
      if (!lowerText.includes(needle.toLowerCase())) {
        return { ok: false, reason: `Reply missing "${needle}"`, toolsCalled };
      }
    }
    if (c.expectedTextAny && c.expectedTextAny.length > 0) {
      if (!c.expectedTextAny.some((n) => lowerText.includes(n.toLowerCase()))) {
        return {
          ok: false,
          reason: `Reply missing any of [${c.expectedTextAny.join(', ')}]`,
          toolsCalled,
        };
      }
    }

    if (c.expectedState) {
      const dbTasks = await taskRepository.findAll(EVAL_USER_ID, {
        status: 'all',
        sortBy: 'createdAt',
        sortOrder: 'asc',
      });
      const st = c.expectedState;

      if (st.exactTaskCount !== undefined && dbTasks.length !== st.exactTaskCount) {
        return {
          ok: false,
          reason: `Expected ${st.exactTaskCount} tasks, got ${dbTasks.length}`,
          toolsCalled,
        };
      }
      if (st.minTasks !== undefined && dbTasks.length < st.minTasks) {
        return {
          ok: false,
          reason: `Expected >= ${st.minTasks} tasks, got ${dbTasks.length}`,
          toolsCalled,
        };
      }
      for (const titlePart of st.titleContains ?? []) {
        if (!dbTasks.some((t) => t.title.toLowerCase().includes(titlePart.toLowerCase()))) {
          return { ok: false, reason: `No task title contains "${titlePart}"`, toolsCalled };
        }
      }
      for (const titlePart of st.highPriorityTitleContains ?? []) {
        if (
          !dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && t.priority === 'HIGH',
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" not HIGH priority`, toolsCalled };
        }
      }
      for (const titlePart of st.lowPriorityTitleContains ?? []) {
        if (
          !dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && t.priority === 'LOW',
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" not LOW priority`, toolsCalled };
        }
      }
      for (const titlePart of st.notHighPriorityTitleContains ?? []) {
        if (
          dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && t.priority === 'HIGH',
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" unexpectedly became HIGH`, toolsCalled };
        }
      }
      for (const titlePart of st.nullDueDateTitleContains ?? []) {
        if (
          !dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && t.dueDate === null,
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" dueDate not cleared`, toolsCalled };
        }
      }
      for (const descPart of st.descriptionContains ?? []) {
        if (
          !dbTasks.some((t) => (t.description ?? '').toLowerCase().includes(descPart.toLowerCase()))
        ) {
          return { ok: false, reason: `No task description contains "${descPart}"`, toolsCalled };
        }
      }
      for (const titlePart of st.completedTitleContains ?? []) {
        if (
          !dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && t.completed,
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" not completed`, toolsCalled };
        }
      }
      for (const titlePart of st.pendingTitleContains ?? []) {
        if (
          !dbTasks.some(
            (t) => t.title.toLowerCase().includes(titlePart.toLowerCase()) && !t.completed,
          )
        ) {
          return { ok: false, reason: `Task "${titlePart}" should remain pending`, toolsCalled };
        }
      }
      for (const titlePart of st.stillExistsTitleContains ?? []) {
        if (!dbTasks.some((t) => t.title.toLowerCase().includes(titlePart.toLowerCase()))) {
          return { ok: false, reason: `Task "${titlePart}" was deleted unexpectedly`, toolsCalled };
        }
      }
      if (st.minPendingActions !== undefined) {
        const db = getDb();
        const pa = await db
          .select()
          .from(pendingActions)
          .where(eq(pendingActions.userId, EVAL_USER_ID));
        if (pa.length < st.minPendingActions) {
          return {
            ok: false,
            reason: `Expected >= ${st.minPendingActions} pending_actions, got ${pa.length}`,
            toolsCalled,
          };
        }
      }
    }

    return { ok: true, toolsCalled };
  } finally {
    taskService.create = origCreate;
    await cleanEvalUser();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const liveMode = args.includes('--live');
  const env = getServerEnv();

  const casesPath = path.resolve(process.cwd(), 'tests/evals/cases.json');
  const cases = JSON.parse(fs.readFileSync(casesPath, 'utf8')) as EvalCase[];

  console.log(`\n=== Todo Agent Evals (${liveMode ? 'LIVE' : 'DRY-RUN'}) ===`);
  console.log(`Cases: ${cases.length} | Threshold: ${env.EVAL_PASS_THRESHOLD}%\n`);

  let passed = 0;
  for (const c of cases) {
    try {
      const res = await evaluateCase(c, liveMode);
      if (res.ok) {
        passed += 1;
        console.log(`[PASS] ${c.id} (${c.category}) tools=[${res.toolsCalled.join(', ')}]`);
      } else {
        console.log(
          `[FAIL] ${c.id} (${c.category}) tools=[${res.toolsCalled.join(', ')}] -> ${res.reason}`,
        );
      }
    } catch (error) {
      console.log(
        `[FAIL] ${c.id} (${c.category}) -> ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  const rate = cases.length > 0 ? Math.round((passed / cases.length) * 1000) / 10 : 0;
  console.log(`\nResult: ${passed}/${cases.length} passed (${rate}%)`);

  if (liveMode && rate < env.EVAL_PASS_THRESHOLD) {
    console.error(`Pass rate ${rate}% is below threshold ${env.EVAL_PASS_THRESHOLD}%`);
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error('Eval runner failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPool();
  });
