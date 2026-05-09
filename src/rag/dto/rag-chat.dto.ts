import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class RagChatDto {
  @ApiProperty({ description: 'User question for grounded RAG answer.' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  question!: string;

  @ApiPropertyOptional({
    description: 'Existing conversation id; omit to start a new session.',
  })
  @IsOptional()
  @IsUUID('4')
  conversationId?: string;
}
