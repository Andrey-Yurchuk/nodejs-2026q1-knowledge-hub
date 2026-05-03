import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export enum SummarizeMaxLength {
  short = 'short',
  medium = 'medium',
  detailed = 'detailed',
}

export class SummarizeArticleDto {
  @ApiPropertyOptional({ enum: SummarizeMaxLength, default: 'medium' })
  @IsOptional()
  @IsEnum(SummarizeMaxLength)
  maxLength?: SummarizeMaxLength;
}
