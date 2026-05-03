import { Injectable } from '@nestjs/common';

export type AiLatencyEntry = {
  count: number;
  totalMs: number;
  avgMs: number;
};

export type AiCacheCounters = {
  hits: number;
  misses: number;
  hitRatio: number;
};

export type AiUsageSnapshot = {
  totalRequests: number;
  requestsByEndpoint: Record<string, number>;
  tokens?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  latencyMs?: {
    byEndpoint: Record<string, AiLatencyEntry>;
  };
  cache?: {
    summarize: AiCacheCounters;
    translate: AiCacheCounters;
  };
  diagnostics?: {
    processStartedAtUtc: string;
    processUptimeSec: number;
  };
};

@Injectable()
export class AiUsageService {
  private readonly processStartedAtMs = Date.now();

  private totalRequests = 0;
  private readonly byEndpoint = new Map<string, number>();
  private promptTokens = 0;
  private candidateTokens = 0;
  private totalTokens = 0;

  private readonly geminiLatency = new Map<
    string,
    { count: number; totalMs: number }
  >();

  private summarizeHits = 0;
  private summarizeMisses = 0;
  private translateHits = 0;
  private translateMisses = 0;

  recordRequest(endpoint: string): void {
    this.totalRequests += 1;
    const prev = this.byEndpoint.get(endpoint) ?? 0;
    this.byEndpoint.set(endpoint, prev + 1);
  }

  recordGeminiLatency(endpoint: string, ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) {
      return;
    }
    const prev = this.geminiLatency.get(endpoint) ?? { count: 0, totalMs: 0 };
    prev.count += 1;
    prev.totalMs += ms;
    this.geminiLatency.set(endpoint, prev);
  }

  recordCache(op: 'summarize' | 'translate', result: 'hit' | 'miss'): void {
    if (op === 'summarize') {
      if (result === 'hit') {
        this.summarizeHits += 1;
      } else {
        this.summarizeMisses += 1;
      }
      return;
    }
    if (result === 'hit') {
      this.translateHits += 1;
    } else {
      this.translateMisses += 1;
    }
  }

  recordTokens(metadata: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  }): void {
    if (
      typeof metadata.promptTokenCount === 'number' &&
      Number.isFinite(metadata.promptTokenCount)
    ) {
      this.promptTokens += metadata.promptTokenCount;
    }
    if (
      typeof metadata.candidatesTokenCount === 'number' &&
      Number.isFinite(metadata.candidatesTokenCount)
    ) {
      this.candidateTokens += metadata.candidatesTokenCount;
    }
    if (
      typeof metadata.totalTokenCount === 'number' &&
      Number.isFinite(metadata.totalTokenCount)
    ) {
      this.totalTokens += metadata.totalTokenCount;
    }
  }

  snapshot(): AiUsageSnapshot {
    const requestsByEndpoint: Record<string, number> = {};
    for (const [k, v] of this.byEndpoint) {
      requestsByEndpoint[k] = v;
    }

    const out: AiUsageSnapshot = {
      totalRequests: this.totalRequests,
      requestsByEndpoint,
      diagnostics: {
        processStartedAtUtc: new Date(this.processStartedAtMs).toISOString(),
        processUptimeSec: Math.floor(
          (Date.now() - this.processStartedAtMs) / 1000,
        ),
      },
    };

    if (
      this.promptTokens > 0 ||
      this.candidateTokens > 0 ||
      this.totalTokens > 0
    ) {
      out.tokens = {
        promptTokenCount: this.promptTokens,
        candidatesTokenCount: this.candidateTokens,
        totalTokenCount: this.totalTokens,
      };
    }

    if (this.geminiLatency.size > 0) {
      const byEndpoint: Record<string, AiLatencyEntry> = {};
      for (const [ep, v] of this.geminiLatency) {
        byEndpoint[ep] = {
          count: v.count,
          totalMs: v.totalMs,
          avgMs: v.count > 0 ? Math.round(v.totalMs / v.count) : 0,
        };
      }
      out.latencyMs = { byEndpoint };
    }

    const sumTotal = this.summarizeHits + this.summarizeMisses;
    const trTotal = this.translateHits + this.translateMisses;
    if (sumTotal > 0 || trTotal > 0) {
      out.cache = {
        summarize: {
          hits: this.summarizeHits,
          misses: this.summarizeMisses,
          hitRatio:
            sumTotal > 0
              ? Math.round((this.summarizeHits / sumTotal) * 1000) / 1000
              : 0,
        },
        translate: {
          hits: this.translateHits,
          misses: this.translateMisses,
          hitRatio:
            trTotal > 0
              ? Math.round((this.translateHits / trTotal) * 1000) / 1000
              : 0,
        },
      };
    }

    return out;
  }
}
