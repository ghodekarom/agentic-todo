export type ErrorCode =
  'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'RATE_LIMITED' | 'MODEL_UNAVAILABLE' | 'INTERNAL';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: ErrorCode,
    statusCode: number,
    message: string,
    details?: unknown,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: unknown) {
    super('VALIDATION_ERROR', 400, message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super('NOT_FOUND', 404, message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict with current resource state', details?: unknown) {
    super('CONFLICT', 409, message, details);
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Too many requests') {
    super('RATE_LIMITED', 429, message);
  }
}

export class ModelUnavailableError extends AppError {
  constructor(
    message = 'The assistant is currently unavailable. Please try again.',
    options?: ErrorOptions,
  ) {
    super('MODEL_UNAVAILABLE', 503, message, undefined, options);
  }
}

export class InternalError extends AppError {
  constructor(message = 'An internal error occurred', options?: ErrorOptions) {
    super('INTERNAL', 500, message, undefined, options);
  }
}
