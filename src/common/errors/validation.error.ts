export class ValidationError extends Error {
  readonly statusCode = 400 as const;

  constructor(message = 'Bad Request') {
    super(message);
    this.name = 'ValidationError';
    Error.captureStackTrace?.(this, this.constructor);
  }
}
