import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RagChatDto } from './dto/rag-chat.dto';
import { RagIndexDto } from './dto/rag-index.dto';
import { RagSearchDto } from './dto/rag-search.dto';
import { RagService } from './rag.service';

@ApiTags('ai-rag')
@ApiBearerAuth('JWT')
@Controller('ai/rag')
export class RagController {
  constructor(private readonly rag: RagService) {}

  @Post('index')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Build or refresh the RAG vector index from articles' })
  @ApiOkResponse({
    description: 'Indexing finished',
    schema: {
      example: {
        indexedArticles: 3,
        indexedChunks: 42,
        vectorCollection: 'knowledge_hub_articles',
      },
    },
  })
  @ApiServiceUnavailableResponse({
    description: 'Qdrant or Gemini temporarily unavailable',
  })
  index(@Body() dto: RagIndexDto) {
    return this.rag.index(dto);
  }

  @Post('search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Semantic search over indexed article chunks' })
  @ApiOkResponse({
    description: 'Ranked chunks',
    schema: {
      example: {
        results: [
          {
            articleId: '…',
            articleTitle: '…',
            chunk: '…',
            similarity: 0.82,
          },
        ],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Missing or invalid query' })
  @ApiServiceUnavailableResponse({
    description: 'Qdrant or Gemini temporarily unavailable',
  })
  search(@Body() dto: RagSearchDto) {
    return this.rag.search(dto);
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'RAG chat grounded on retrieved article chunks' })
  @ApiOkResponse({
    description: 'Answer with sources and conversation id',
    schema: {
      example: {
        answer: '…',
        sources: [
          {
            articleId: '…',
            articleTitle: '…',
            relevantChunk: '…',
          },
        ],
        conversationId: '…',
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Missing or invalid question' })
  @ApiServiceUnavailableResponse({
    description: 'Qdrant or Gemini temporarily unavailable',
  })
  chat(@Body() dto: RagChatDto) {
    return this.rag.chat(dto);
  }

  @Delete('index/articles/:articleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove all vectors for one article from the index' })
  @ApiNoContentResponse({ description: 'Vectors removed' })
  @ApiNotFoundResponse({ description: 'No vectors for this article' })
  @ApiServiceUnavailableResponse({ description: 'Qdrant unavailable' })
  async removeArticle(@Param('articleId', ParseUUIDPipe) articleId: string) {
    await this.rag.removeArticleFromIndex(articleId);
  }

  @Get('chat/:conversationId/history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inspect in-memory RAG conversation turns' })
  @ApiOkResponse({
    description: 'Stored turns for this conversation id',
    schema: {
      example: {
        conversationId: '…',
        messages: [{ role: 'user', text: '…' }],
      },
    },
  })
  chatHistory(@Param('conversationId', ParseUUIDPipe) conversationId: string) {
    return this.rag.getChatHistory(conversationId);
  }
}
