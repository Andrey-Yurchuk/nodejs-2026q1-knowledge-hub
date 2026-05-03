import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { describe, it, expect } from 'vitest';

describe('ParseUUIDPipe', () => {
  const pipe = new ParseUUIDPipe();
  const meta = {
    type: 'param',
    metatype: String,
    data: 'id',
  } as import('@nestjs/common').ArgumentMetadata;

  it('passes valid UUID v4', async () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await expect(pipe.transform(id, meta)).resolves.toBe(id);
  });

  it('throws BadRequestException for invalid uuid string', async () => {
    await expect(pipe.transform('not-a-uuid', meta)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws for malformed uuid', async () => {
    await expect(
      pipe.transform('zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz', meta),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
