export class UnauthorizedError extends Error {
  readonly statusCode = 401 as const;

  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
    Error.captureStackTrace?.(this, this.constructor);
  }
}
