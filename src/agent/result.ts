import { ZodError } from 'zod';
import { AppError } from '@/lib/errors';

export type ToolResult<T> =
  { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export function ok<T>(data: T): ToolResult<T> {
  return { ok: true, data };
}

export function fail(code: string, message: string): ToolResult<never> {
  return { ok: false, error: { code, message } };
}

export function wrapToolError(error: unknown): ToolResult<never> {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return fail('VALIDATION_ERROR', firstIssue?.message ?? 'Invalid tool arguments');
  }

  if (error instanceof AppError) {
    return fail(error.code, error.message);
  }

  return fail('INTERNAL', 'Unexpected error while executing tool');
}
