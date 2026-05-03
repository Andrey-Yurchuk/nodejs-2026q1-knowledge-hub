export class NotFoundError extends Error {
  readonly statusCode = 404 as const;

  constructor(message = 'Not Found') {
    super(message);
    this.name = 'NotFoundError';
    Error.captureStackTrace?.(this, this.constructor);
  }
}
