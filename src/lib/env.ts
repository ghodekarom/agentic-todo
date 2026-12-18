import { z } from 'zod';

const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default('Todo'),
  NEXT_PUBLIC_DEFAULT_MODE: z.enum(['classic', 'agent']).default('classic'),
  NEXT_PUBLIC_APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  NEXT_PUBLIC_API_BASE_URL: z.string().default(''),
  NEXT_PUBLIC_ENABLE_VOICE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  NEXT_PUBLIC_VOICE_DEFAULT_LANG: z.enum(['en-IN', 'hi-IN']).default('en-IN'),
});

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL'),
  DATABASE_URL_TEST: z
    .string()
    .url('DATABASE_URL_TEST must be a valid PostgreSQL connection URL')
    .optional(),
  AI_PROVIDER: z.enum(['anthropic', 'openai', 'google']).default('google'),
  AI_MODEL: z.string().default(''),
  ANTHROPIC_API_KEY: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().default(''),
  GOOGLE_API_KEY: z.string().default(''),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  MAX_AGENT_STEPS: z.coerce.number().int().min(1).max(25).default(8),
  MAX_HISTORY_MESSAGES: z.coerce.number().int().min(1).max(200).default(30),
  MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(16384).default(1024),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  CURRENT_USER_ID: z.string().min(1).default('local-user'),
  CONFIRMATION_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(10),
  EVAL_PASS_THRESHOLD: z.coerce.number().min(0).max(100).default(90),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedClientEnv: ClientEnv | null = null;
let cachedServerEnv: ServerEnv | null = null;

/**
 * Returns Zod-validated public environment variables safe for both client and server.
 */
export function getClientEnv(): ClientEnv {
  if (cachedClientEnv) {
    return cachedClientEnv;
  }

  const parsed = clientEnvSchema.safeParse({
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_DEFAULT_MODE: process.env.NEXT_PUBLIC_DEFAULT_MODE,
    NEXT_PUBLIC_APP_TIMEZONE: process.env.NEXT_PUBLIC_APP_TIMEZONE,
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_ENABLE_VOICE: process.env.NEXT_PUBLIC_ENABLE_VOICE,
    NEXT_PUBLIC_VOICE_DEFAULT_LANG: process.env.NEXT_PUBLIC_VOICE_DEFAULT_LANG,
  });

  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid client environment configuration: ${JSON.stringify(formatted)}`);
  }

  cachedClientEnv = parsed.data;
  return cachedClientEnv;
}

/**
 * Returns Zod-validated server-only environment variables.
 * Throws if invoked from a browser context.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must not be called in browser code');
  }

  if (cachedServerEnv) {
    return cachedServerEnv;
  }

  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid server environment configuration: ${JSON.stringify(formatted)}`);
  }

  cachedServerEnv = parsed.data;
  return cachedServerEnv;
}

/**
 * Clears cached env objects (intended for unit tests only).
 */
export function resetEnvCacheForTests(): void {
  cachedClientEnv = null;
  cachedServerEnv = null;
}
