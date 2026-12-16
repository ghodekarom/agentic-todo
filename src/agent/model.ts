import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { getServerEnv } from '@/lib/env';
import { ModelUnavailableError } from '@/lib/errors';

/**
 * Resolves the configured LLM from environment variables (AI_PROVIDER, AI_MODEL).
 * Never hardcodes a provider or model ID (FR-AGENT-008).
 */
export function getLanguageModel(override?: LanguageModel): LanguageModel {
  if (override) {
    return override;
  }

  const env = getServerEnv();
  const modelId = env.AI_MODEL.trim();
  if (!modelId) {
    throw new ModelUnavailableError();
  }

  switch (env.AI_PROVIDER) {
    case 'google': {
      const apiKey = (env.GOOGLE_GENERATIVE_AI_API_KEY || env.GOOGLE_API_KEY).trim();
      if (!apiKey) {
        throw new ModelUnavailableError();
      }
      const google = createGoogle({ apiKey });
      return google(modelId);
    }
    case 'openai': {
      const apiKey = env.OPENAI_API_KEY.trim();
      if (!apiKey) {
        throw new ModelUnavailableError();
      }
      const openai = createOpenAI({ apiKey });
      return openai(modelId);
    }
    case 'anthropic': {
      const apiKey = env.ANTHROPIC_API_KEY.trim();
      if (!apiKey) {
        throw new ModelUnavailableError();
      }
      const anthropic = createAnthropic({ apiKey });
      return anthropic(modelId);
    }
    default: {
      throw new ModelUnavailableError();
    }
  }
}
