import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class GeneratePromptDto {
  @ApiProperty({
    example: 'List three bullet points about testing NestJS services.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(16_384)
  prompt: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Conversation id returned by the server; send the same sessionId on the next POST /ai/generate for short-lived in-memory message history.',
  })
  @IsOptional()
  @IsUUID('4')
  sessionId?: string;
}
