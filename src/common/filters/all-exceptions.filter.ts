import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../errors';
import { AppLoggerService } from '../logging/app-logger.service';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = {
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred',
    };

    if (exception instanceof NotFoundError) {
      status = exception.statusCode;
      body = {
        statusCode: status,
        message: exception.message,
        error: 'Not Found',
      };
    } else if (exception instanceof ValidationError) {
      status = exception.statusCode;
      body = {
        statusCode: status,
        message: exception.message,
        error: 'Bad Request',
      };
    } else if (exception instanceof UnauthorizedError) {
      status = exception.statusCode;
      body = {
        statusCode: status,
        message: exception.message,
        error: 'Unauthorized',
      };
    } else if (exception instanceof ForbiddenError) {
      status = exception.statusCode;
      body = {
        statusCode: status,
        message: exception.message,
        error: 'Forbidden',
      };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const raw = exception.getResponse();
      if (typeof raw === 'string') {
        body = {
          statusCode: status,
          message: raw,
          error: HttpStatus[status] ?? 'Error',
        };
      } else if (typeof raw === 'object' && raw !== null) {
        body = { ...(raw as Record<string, unknown>) };
        body.statusCode ??= status;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = {
          statusCode: status,
          message: 'Resource not found',
          error: 'Not Found',
        };
      }
    }

    const label = `${req.method} ${req.originalUrl ?? req.url}`;

    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      const stack =
        exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`${label}`, stack, 'Exceptions');
    } else if (exception instanceof Error) {
      this.logger.warn(`${label} ${exception.message}`, 'Exceptions');
    }

    res.status(status).json(body);
  }
}
