import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError, type ErrorCode } from './errors';
import { logger } from './logger';

export interface ErrorResponseBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
}

export interface RouteContext {
  requestId: string;
}

export function mapErrorToResponse(
  error: unknown,
  requestId: string,
): NextResponse<ErrorResponseBody> {
  if (error instanceof ZodError) {
    const body: ErrorResponseBody = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: error.flatten().fieldErrors,
      },
    };
    return NextResponse.json(body, {
      status: 400,
      headers: { 'x-request-id': requestId },
    });
  }

  if (error instanceof AppError) {
    const safeMessage =
      error.code === 'INTERNAL'
        ? 'An internal error occurred'
        : error.code === 'MODEL_UNAVAILABLE'
          ? 'The assistant is currently unavailable. Please try again.'
          : error.message;

    if (error.statusCode >= 500) {
      logger.error('Server application error', {
        requestId,
        code: error.code,
        error,
      });
    } else {
      logger.warn('Client application error', {
        requestId,
        code: error.code,
        statusCode: error.statusCode,
        message: error.message,
      });
    }

    const body: ErrorResponseBody = {
      error: {
        code: error.code,
        message: safeMessage,
        ...(error.details !== undefined && error.statusCode < 500
          ? { details: error.details }
          : {}),
      },
    };

    return NextResponse.json(body, {
      status: error.statusCode,
      headers: { 'x-request-id': requestId },
    });
  }

  logger.error('Unhandled route error', { requestId, error });

  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL',
        message: 'An internal error occurred',
      },
    },
    {
      status: 500,
      headers: { 'x-request-id': requestId },
    },
  );
}

/**
 * Wraps a Next.js App Router handler with a requestId, structured error mapping,
 * and safe 500 handling (never leaking stack traces or SQL details to clients).
 */
export function handleRoute<TArgs extends unknown[]>(
  handler: (ctx: RouteContext, ...args: TArgs) => Promise<Response>,
): (...args: TArgs) => Promise<Response> {
  return async (...args: TArgs): Promise<Response> => {
    const requestId = crypto.randomUUID();
    try {
      const response = await handler({ requestId }, ...args);
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      return mapErrorToResponse(error, requestId);
    }
  };
}
