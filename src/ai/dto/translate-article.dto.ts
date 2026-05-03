import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TranslateArticleDto {
  @ApiProperty({ example: 'de' })
  @IsString()
  @IsNotEmpty({ message: 'targetLanguage must not be empty' })
  targetLanguage: string;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  sourceLanguage?: string;
}
