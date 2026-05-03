import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export enum AnalyzeTask {
  review = 'review',
  bugs = 'bugs',
  optimize = 'optimize',
  explain = 'explain',
}

export class AnalyzeArticleDto {
  @ApiPropertyOptional({ enum: AnalyzeTask, default: 'review' })
  @IsOptional()
  @IsEnum(AnalyzeTask)
  task?: AnalyzeTask;
}
