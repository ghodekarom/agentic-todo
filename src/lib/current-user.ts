import { getServerEnv } from './env';

/**
 * Returns the active user identifier from server configuration.
 * Auth can later replace this single function with session resolution
 * without changing services or repositories (SRS C-6).
 */
export function getCurrentUserId(): string {
  return getServerEnv().CURRENT_USER_ID;
}
