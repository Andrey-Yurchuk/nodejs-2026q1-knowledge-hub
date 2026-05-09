import { ConfigService } from '@nestjs/config';
import { HttpException, HttpStatus } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiService } from './gemini.service';

function makeConfig(
  overrides: Partial<Record<string, string | undefined>> = {},
): ConfigService {
  const map: Record<string, string | undefined> = {
    GEMINI_API_KEY: 'test-key',
    GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
    ...overrides,
  };
  return {
    get: (key: string) => map[key],
  } as unknown as ConfigService;
}

describe('GeminiService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('embedTexts', () => {
    it('returns [] for empty or whitespace-only inputs', async () => {
      const service = new GeminiService(makeConfig());
      await expect(service.embedTexts([])).resolves.toEqual([]);
      await expect(service.embedTexts(['  ', '\t'])).resolves.toEqual([]);
    });

    it('throws when GEMINI_API_KEY is missing', async () => {
      const service = new GeminiService(
        makeConfig({ GEMINI_API_KEY: undefined }),
      );
      await expect(service.embedTexts(['hello'])).rejects.toMatchObject({
        status: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    });

    it('POSTs batchEmbedContents and returns vectors in order', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          embeddings: [{ values: [0.1, 0.2] }, { values: [0.3, 0.4] }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const service = new GeminiService(makeConfig());
      const out = await service.embedTexts(['a', 'b'], {
        taskType: 'RETRIEVAL_DOCUMENT',
      });

      expect(out).toEqual([
        [0.1, 0.2],
        [0.3, 0.4],
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('gemini-embedding-001:batchEmbedContents');
      expect(url).toContain('key=test-key');
      const body = JSON.parse(init.body as string) as {
        requests: Array<{
          model: string;
          task_type?: string;
          output_dimensionality?: number;
        }>;
      };
      expect(body.requests).toHaveLength(2);
      expect(body.requests[0].model).toBe('models/gemini-embedding-001');
      expect(body.requests[0].task_type).toBe('RETRIEVAL_DOCUMENT');
      expect(body.requests[0].output_dimensionality).toBe(768);
    });

    it('omits task_type for gemini-embedding-2', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          embeddings: [{ values: [0.1, 0.2] }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const service = new GeminiService(
        makeConfig({ GEMINI_EMBEDDING_MODEL: 'gemini-embedding-2' }),
      );
      await service.embedTexts(['x'], { taskType: 'RETRIEVAL_DOCUMENT' });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(init.body as string) as {
        requests: Array<{ task_type?: string; output_dimensionality?: number }>;
      };
      expect(body.requests[0].task_type).toBeUndefined();
      expect(body.requests[0].output_dimensionality).toBe(768);
    });

    it('retries on 503 then succeeds', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: async () => ({
            error: { status: 'UNAVAILABLE', message: 'upstream' },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            embeddings: [{ values: [1, 2, 3] }],
          }),
        });
      vi.stubGlobal('fetch', fetchMock);

      const service = new GeminiService(makeConfig());
      const out = await service.embedTexts(['x']);
      expect(out).toEqual([[1, 2, 3]]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('throws HttpException on invalid API key response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 403,
          json: async () => ({
            error: { status: 'PERMISSION_DENIED', message: 'API key invalid' },
          }),
        }),
      );

      const service = new GeminiService(makeConfig());
      await expect(service.embedTexts(['x'])).rejects.toBeInstanceOf(
        HttpException,
      );
    });
  });
});
