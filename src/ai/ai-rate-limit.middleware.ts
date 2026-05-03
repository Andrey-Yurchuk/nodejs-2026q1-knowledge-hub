import { Injectable, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NextFunction, Request, Response } from 'express';

const WINDOW_MS = 60_000;

@Injectable()
export class AiRateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly config: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const rpmRaw = Number(this.config.get<string>('AI_RATE_LIMIT_RPM') ?? 20);
    const limit =
      Number.isFinite(rpmRaw) && rpmRaw > 0 ? Math.floor(rpmRaw) : 20;

    const forwarded = req.headers['x-forwarded-for'];
    const ipFromHeader =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : undefined;
    const ip = ipFromHeader || req.ip || req.socket.remoteAddress || 'unknown';

    const key = `${ip}:ai`;

    const now = Date.now();
    const prev = this.buckets.get(key) ?? [];
    const fresh = prev.filter((t) => now - t < WINDOW_MS);

    if (fresh.length >= limit) {
      const oldest = Math.min(...fresh);
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldest + WINDOW_MS - now) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ message: 'Too many AI requests' });
      return;
    }

    fresh.push(now);
    this.buckets.set(key, fresh);
    next();
  }
}
