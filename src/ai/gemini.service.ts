import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const DEFAULT_BASE = 'https://generativelanguage.googleapis.com';
const DEFAULT_MODEL = 'gemini-2.0-flash';
const MAX_RETRIES = 3;
const HTTP_TIMEOUT_MS = 55_000;

type GeminiErrorBody = {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: unknown;
  };
};

type GeminiGenerateResponse = GeminiErrorBody & {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

export type GeminiGeneration = {
  text: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

export type GeminiConversationTurn = {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
};

class GeminiRetryNeeded extends Error {
  constructor() {
    super('GeminiRetryNeeded');
    this.name = 'GeminiRetryNeeded';
  }
}

@Injectable()
export class GeminiService {
  constructor(private readonly config: ConfigService) {}

  /** Одна реплика пользователя → generateContent */
  generateWithContents(
    userText: string,
    systemInstruction?: string,
  ): Promise<GeminiGeneration> {
    return this.generateWithConversation(
      [{ role: 'user', parts: [{ text: userText }] }],
      systemInstruction,
    );
  }

  /** Цепочка user/model как в Gemini multi-turn REST. Ключ только в URL. */
  async generateWithConversation(
    contents: GeminiConversationTurn[],
    systemInstruction?: string,
  ): Promise<GeminiGeneration> {
    if (!contents.length) {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Empty conversation.',
          error: 'Bad Request',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    const baseRaw =
      this.config.get<string>('GEMINI_API_BASE_URL')?.trim() ?? DEFAULT_BASE;
    const base = baseRaw.replace(/\/+$/, '');
    const modelRaw =
      this.config.get<string>('GEMINI_MODEL')?.trim() ?? DEFAULT_MODEL;

    if (!apiKey) {
      throw new HttpException(
        {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: 'GEMINI_API_KEY is not configured',
          error: 'Internal Server Error',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const path = `/v1beta/models/${encodeURIComponent(modelRaw)}:generateContent`;
    const url = `${base}${path}?${new URLSearchParams({ key: apiKey }).toString()}`;

    const body: Record<string, unknown> = { contents };
    if (systemInstruction?.trim()) {
      body.systemInstruction = {
        parts: [{ text: systemInstruction }],
      };
    }

    const bodyStr = JSON.stringify(body);

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await this.runOneAttempt(url, bodyStr);
      } catch (e) {
        if (e instanceof HttpException) {
          throw e;
        }

        const retryDueToUpstream = e instanceof GeminiRetryNeeded;

        let retryDueToNetwork = false;
        if (
          !(e instanceof HttpException) &&
          !retryDueToUpstream &&
          attempt < MAX_RETRIES
        ) {
          retryDueToNetwork =
            GeminiService.isLikelyTransientNetwork(e) ||
            GeminiService.isAbortError(e);
        }

        if (
          attempt < MAX_RETRIES &&
          (retryDueToUpstream || retryDueToNetwork)
        ) {
          await this.delay(250 * 2 ** attempt);
          continue;
        }

        throw new HttpException(
          {
            statusCode: HttpStatus.SERVICE_UNAVAILABLE,
            message: 'Gemini is temporarily unreachable. Please retry later.',
            error: 'Service Unavailable',
          },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }
  }

  private async runOneAttempt(
    url: string,
    bodyStr: string,
  ): Promise<GeminiGeneration> {
    const controller = AbortSignal.timeout(HTTP_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        signal: controller,
      });
    } catch {
      throw new GeminiRetryNeeded();
    }

    let json: GeminiGenerateResponse;
    try {
      json = (await res.json()) as GeminiGenerateResponse;
    } catch {
      if (res.status >= 500 && res.status !== 599) {
        throw new GeminiRetryNeeded();
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Unreadable Gemini response.',
          error: 'Service Unavailable',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (json.error) {
      GeminiService.mapJsonErrorThrowOrRetryNeeded(res.status, json);
    }

    if (!res.ok) {
      GeminiService.mapHttpStatusThrowOrRetryNeeded(res.status, json);
    }

    const finish = json.candidates?.[0]?.finishReason;
    if (finish === 'SAFETY' || finish === 'BLOCKLIST') {
      throw new HttpException(
        {
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Gemini declined to generate content for safety reasons.',
          error: 'Service Unavailable',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? '').join('');
    if (!text.trim()) {
      throw new HttpException(
        {
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Gemini returned an empty reply.',
          error: 'Service Unavailable',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    return {
      text: text.trim(),
      usageMetadata: json.usageMetadata,
    };
  }

  private static mapJsonErrorThrowOrRetryNeeded(
    status: number,
    json: GeminiGenerateResponse,
  ): never {
    const codeEnum = json.error?.status ?? '';
    if (codeEnum === 'RESOURCE_EXHAUSTED' || codeEnum === 'UNAVAILABLE') {
      throw new GeminiRetryNeeded();
    }
    const msg =
      typeof json.error?.message === 'string'
        ? json.error.message.toLowerCase()
        : '';
    if (
      msg.includes('resource exhausted') ||
      msg.includes('quota') ||
      msg.includes('rate limit')
    ) {
      throw new GeminiRetryNeeded();
    }
    GeminiService.mapHttpStatusThrowOrRetryNeeded(status, json);
  }

  private static mapHttpStatusThrowOrRetryNeeded(
    status: number,
    json: GeminiGenerateResponse,
  ): never {
    if (status === 429 || status >= 500 || status === 408 || status === 503) {
      throw new GeminiRetryNeeded();
    }

    const statusEnum = json.error?.status ?? '';
    const msg =
      typeof json.error?.message === 'string'
        ? json.error.message.toLowerCase()
        : '';

    const authFailures =
      status === 401 ||
      status === 403 ||
      /api key not valid|permission_denied|api_key_invalid/i.test(
        statusEnum + msg,
      );

    const badKeyIssue =
      (status === 400 &&
        (/api.?key/i.test(msg) || /invalid.?key/i.test(msg))) ||
      authFailures;

    if (badKeyIssue) {
      throw new HttpException(
        {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message:
            status === 400 && /API key/i.test(msg)
              ? 'Invalid Gemini configuration or credentials.'
              : 'Gemini rejected the request credentials.',
          error: 'Internal Server Error',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    throw new HttpException(
      {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          typeof json.error?.message === 'string'
            ? 'Gemini request failed upstream.'
            : 'Gemini error.',
        error: 'Service Unavailable',
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private static isAbortError(err: unknown): boolean {
    return (
      err instanceof Error &&
      (err.name === 'AbortError' ||
        err.name === 'TimeoutError' ||
        (err as { code?: string }).code === 'ABORT_ERR')
    );
  }

  private static isLikelyTransientNetwork(err: unknown): boolean {
    if (!(err instanceof Error)) {
      return false;
    }
    const m = err.message.toLowerCase();
    const n = err.name ?? '';
    return (
      n === 'AbortError' ||
      n === 'TimeoutError' ||
      m.includes('fetch failed') ||
      m.includes('econnreset') ||
      m.includes('econnrefused') ||
      m.includes('etimedout') ||
      m.includes('enotfound') ||
      m.includes('network') ||
      m.includes('socket')
    );
  }
}
