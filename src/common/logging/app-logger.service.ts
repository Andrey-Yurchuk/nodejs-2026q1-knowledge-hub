import { Injectable, LoggerService } from '@nestjs/common';
import { join } from 'node:path';
import { RotatingFileWriter } from './rotating-file-writer';

const LEVEL_RANK: Record<string, number> = {
  verbose: 0,
  debug: 1,
  log: 2,
  warn: 3,
  error: 4,
};

@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly isProduction = process.env.NODE_ENV === 'production';
  private readonly minRank: number;
  private readonly fileWriter: RotatingFileWriter | null;

  constructor() {
    const raw = (process.env.LOG_LEVEL || 'log').toLowerCase();
    this.minRank = LEVEL_RANK[raw] ?? LEVEL_RANK.log;

    const maxKb = Number(process.env.LOG_MAX_FILE_SIZE) || 1024;
    const maxBytes = Math.max(1, maxKb) * 1024;
    const logPath =
      process.env.LOG_FILE_PATH ?? join(process.cwd(), 'logs', 'app.log');
    try {
      this.fileWriter = new RotatingFileWriter(logPath, maxBytes);
    } catch {
      this.fileWriter = null;
    }
  }

  private shouldEmit(level: keyof typeof LEVEL_RANK): boolean {
    return LEVEL_RANK[level] >= this.minRank;
  }

  private line(
    level: string,
    message: unknown,
    context?: string,
    trace?: string,
  ): string {
    const msg = typeof message === 'string' ? message : JSON.stringify(message);
    if (this.isProduction) {
      return JSON.stringify({
        time: new Date().toISOString(),
        severity: level,
        context: context ?? 'App',
        msg,
        ...(trace ? { trace } : {}),
      });
    }
    const c = context ? `[${context}] ` : '';
    return `${new Date().toISOString()} ${c}${level.toUpperCase()} ${msg}${trace ? `\n${trace}` : ''}`;
  }

  private emit(
    level: keyof typeof LEVEL_RANK,
    message: unknown,
    context?: string,
    trace?: string,
  ): void {
    if (!this.shouldEmit(level)) {
      return;
    }
    const out = this.line(level, message, context, trace);
    if (level === 'error') {
      console.error(out);
    } else {
      console.log(out);
    }
    this.fileWriter?.appendLine(out);
  }

  log(message: unknown, context?: string): void {
    this.emit('log', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.emit('error', message, context, trace);
  }

  warn(message: unknown, context?: string): void {
    this.emit('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.emit('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.emit('verbose', message, context);
  }
}
