import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { AppLoggerService } from '../logging/app-logger.service';
import { sanitizeForLog } from '../logging/log-sanitize';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: AppLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = Date.now();
    const path = req.originalUrl ?? req.url;
    const safeBody = sanitizeForLog(req.body);
    const safeQuery = sanitizeForLog(req.query);
    this.logger.log(
      `Incoming ${req.method} ${path} query=${JSON.stringify(safeQuery)} body=${JSON.stringify(safeBody)}`,
      'HTTP',
    );
    return next.handle().pipe(
      tap({
        finalize: () => {
          const ms = Date.now() - started;
          this.logger.log(
            `Outgoing ${req.method} ${path} status=${res.statusCode} ${ms}ms`,
            'HTTP',
          );
        },
      }),
    );
  }
}
