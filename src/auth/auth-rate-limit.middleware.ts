import { Injectable, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class AuthRateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly config: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const path = req.path;
    if (path !== '/auth/signup' && path !== '/auth/login') {
      next();
      return;
    }

    const windowMs = Number(
      this.config.get<string>('AUTH_RATE_LIMIT_WINDOW_MS') ?? 60_000,
    );
    const max = Number(this.config.get<string>('AUTH_RATE_LIMIT_MAX') ?? 30);
    const window =
      Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60_000;
    const limit = Number.isFinite(max) && max > 0 ? max : 30;

    const forwarded = req.headers['x-forwarded-for'];
    const ipFromHeader =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : undefined;
    const ip = ipFromHeader || req.ip || req.socket.remoteAddress || 'unknown';

    const key = `${ip}:${path}`;
    const now = Date.now();
    const prev = this.buckets.get(key) ?? [];
    const fresh = prev.filter((t) => now - t < window);

    if (fresh.length >= limit) {
      res.status(429).json({ message: 'Too many requests' });
      return;
    }

    fresh.push(now);
    this.buckets.set(key, fresh);
    next();
  }
}
