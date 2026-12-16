import { afterEach, describe, expect, it, vi } from 'vitest';
import { healthService } from '@/services/health.service';
import { healthRepository } from '@/repositories/health.repository';
import { resetEnvCacheForTests, getServerEnv, getClientEnv } from '@/lib/env';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { mapErrorToResponse } from '@/lib/http';

describe('Phase 0 unit smoke tests (NFR-MAINT-001)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetEnvCacheForTests();
  });

  it('healthService returns ok when repository ping succeeds', async () => {
    vi.spyOn(healthRepository, 'ping').mockResolvedValue(true);

    const result = await healthService.check();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(typeof result.timestamp).toBe('string');
  });

  it('healthService returns degraded when repository ping fails', async () => {
    vi.spyOn(healthRepository, 'ping').mockRejectedValue(new Error('Connection refused'));

    const result = await healthService.check();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('disconnected');
  });

  it('mapErrorToResponse maps AppError subclasses cleanly without leaking internals', async () => {
    const notFound = mapErrorToResponse(new NotFoundError('Task not found'), 'req-1');
    expect(notFound.status).toBe(404);
    await expect(notFound.json()).resolves.toEqual({
      error: { code: 'NOT_FOUND', message: 'Task not found' },
    });

    const validation = mapErrorToResponse(
      new ValidationError('Invalid title', { title: ['Required'] }),
      'req-2',
    );
    expect(validation.status).toBe(400);
    await expect(validation.json()).resolves.toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid title',
        details: { title: ['Required'] },
      },
    });
  });

  it('env validation parses server and client config with defaults', () => {
    vi.stubEnv('DATABASE_URL', 'postgres://postgres:password@localhost:5432/todoagent_dev');
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', 'Todo');
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_MODE', 'classic');
    resetEnvCacheForTests();

    const server = getServerEnv();
    const client = getClientEnv();

    expect(server.MAX_AGENT_STEPS).toBe(8);
    expect(server.CURRENT_USER_ID).toBe('local-user');
    expect(client.NEXT_PUBLIC_APP_NAME).toBe('Todo');
    expect(client.NEXT_PUBLIC_DEFAULT_MODE).toBe('classic');
  });
});
