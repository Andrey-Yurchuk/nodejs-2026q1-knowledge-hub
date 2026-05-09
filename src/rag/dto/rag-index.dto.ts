import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsOptional, IsUUID } from 'class-validator';

export class RagIndexDto {
  @ApiPropertyOptional({
    default: true,
    description: 'When true (default), only published articles are indexed.',
  })
  @IsOptional()
  @IsBoolean()
  onlyPublished?: boolean;

  @ApiPropertyOptional({
    type: [String],
    description: 'If set, only these article ids are considered (still filtered by onlyPublished when it is true).',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  articleIds?: string[];

  @ApiPropertyOptional({
    description:
      'Incremental window: only articles with updatedAt >= this ISO-8601 timestamp are indexed (idempotent per article; still deletes+re-upserts touched articles).',
    example: '2026-05-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  updatedAfter?: string;
}
