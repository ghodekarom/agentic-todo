import { describe, expect, it } from 'vitest';
import { streamChatReply } from '@/agent/run-agent';

describe('Phase 2 live model smoke test', () => {
  it('streams a short reply from the configured real LLM', async () => {
    const response = await streamChatReply({
      messages: [
        {
          id: 'live-1',
          role: 'user',
          parts: [{ type: 'text', text: 'Reply with the single word: ready.' }],
        },
      ],
      requestId: 'live-smoke-1',
      userId: 'local-user',
    });

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body.toLowerCase()).toContain('ready');
  }, 30_000);
});
