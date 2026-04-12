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
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { formatListResult } from '../common/utils/list-result.util';
import { StoredComment } from '../database/stored-entities';
import { CommentService } from './comment.service';
import { CommentListQueryDto } from './dto/comment-list-query.dto';
import { CreateCommentDto } from './dto/create-comment.dto';

const COMMENT_SORT_ACCESSORS: Record<
  string,
  (c: StoredComment) => string | number
> = {
  createdAt: (c) => c.createdAt,
  content: (c) => c.content,
};

@ApiTags('comment')
@Controller('comment')
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @Get()
  async findByArticle(@Query() query: CommentListQueryDto) {
    const { articleId, ...listQuery } = query;
    const items = await this.commentService.findByArticleId(articleId);
    return formatListResult(items, listQuery, COMMENT_SORT_ACCESSORS);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.commentService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateCommentDto) {
    return this.commentService.create(dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.commentService.remove(id);
  }
}
