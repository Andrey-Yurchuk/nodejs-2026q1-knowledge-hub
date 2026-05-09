import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsUUID } from 'class-validator';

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
}
