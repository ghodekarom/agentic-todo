import { config as loadEnv } from 'dotenv';
import { runAgentTurn } from '@/agent/run-agent';
import { closeDbPool } from '@/db/client';
import { getCurrentUserId } from '@/lib/current-user';
import { getServerEnv } from '@/lib/env';

loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

async function main() {
  const prompt = process.argv.slice(2).join(' ').trim();
  if (!prompt) {
    console.error('Usage: npm run agent:cli -- "<prompt>"');
    process.exitCode = 1;
    return;
  }

  const env = getServerEnv();
  const userId = getCurrentUserId();

  console.log(`\n=== Todo Agent CLI ===`);
  console.log(
    `Provider: ${env.AI_PROVIDER} | Model: ${env.AI_MODEL} | Timezone: ${env.APP_TIMEZONE}`,
  );
  console.log(`Prompt:   ${prompt}\n`);

  const turn = await runAgentTurn({
    prompt,
    userId,
    now: new Date(),
  });

  turn.steps.forEach((step, idx) => {
    console.log(`--- Step ${idx + 1} (finishReason: ${step.finishReason}) ---`);
    if (step.text.trim()) {
      console.log(`Model text: ${step.text.trim()}`);
    }

    for (const toolCall of step.toolCalls) {
      console.log(`Tool call:  ${toolCall.toolName}`);
      console.log(`Arguments:  ${JSON.stringify(toolCall.input)}`);
    }

    for (const toolResult of step.toolResults) {
      console.log(`Result (${toolResult.toolName}): ${JSON.stringify(toolResult.output)}`);
    }
    console.log('');
  });

  console.log(`=== Final Answer ===`);
  console.log(turn.text);
  console.log(
    `\nTokens: input=${turn.usage.inputTokens ?? 0}, output=${turn.usage.outputTokens ?? 0}, total=${turn.usage.totalTokens ?? 0}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Agent CLI failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPool();
  });
