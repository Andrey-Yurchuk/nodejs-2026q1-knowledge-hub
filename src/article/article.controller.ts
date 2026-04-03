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
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { formatListResult } from '../common/utils/list-result.util';
import { StoredArticle } from '../database/in-memory.store';
import { ArticleService } from './article.service';
import { ArticleQueryDto } from './dto/article-query.dto';

const ARTICLE_SORT_ACCESSORS: Record<
  string,
  (a: StoredArticle) => string | number
> = {
  title: (a) => a.title,
  status: (a) => a.status,
  createdAt: (a) => a.createdAt,
  updatedAt: (a) => a.updatedAt,
};
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';

@ApiTags('article')
@Controller('article')
export class ArticleController {
  constructor(private readonly articleService: ArticleService) {}

  @Get()
  findAll(@Query() query: ArticleQueryDto) {
    const items = this.articleService.findAll(query);
    return formatListResult(items, query, ARTICLE_SORT_ACCESSORS);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.articleService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateArticleDto) {
    return this.articleService.create(dto);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateArticleDto,
  ) {
    return this.articleService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    this.articleService.remove(id);
  }
}
