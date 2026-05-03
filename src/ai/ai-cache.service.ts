import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

@Injectable()
export class AiCacheService {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  constructor(private readonly config: ConfigService) {}

  private ttlSec(): number {
    const n = Number(this.config.get<string>('AI_CACHE_TTL_SEC') ?? 300);
    return Number.isFinite(n) && n > 0 ? n : 300;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) {
      return undefined;
    }
    if (Date.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set<T>(key: string, value: T): void {
    const ttlMs = this.ttlSec() * 1000;
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
  }

  static summarizeKey(input: {
    articleId: string;
    updatedAtMs: number;
    maxLength: string;
  }): string {
    return `sum:${input.articleId}:${input.updatedAtMs}:${input.maxLength}`;
  }

  static translateKey(input: {
    articleId: string;
    updatedAtMs: number;
    targetLanguage: string;
    sourceLanguage: string;
  }): string {
    return `tr:${input.articleId}:${input.updatedAtMs}:${input.targetLanguage}:${input.sourceLanguage}`;
  }
}
