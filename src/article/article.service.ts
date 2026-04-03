import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ArticleStatus } from '../common/enums/article-status.enum';
import { InMemoryStore, StoredArticle } from '../database/in-memory.store';
import { ArticleQueryDto } from './dto/article-query.dto';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';

@Injectable()
export class ArticleService {
  constructor(private readonly store: InMemoryStore) {}

  findAll(query: ArticleQueryDto): StoredArticle[] {
    let list = [...this.store.articles.values()];
    if (query.status !== undefined) {
      list = list.filter((a) => a.status === query.status);
    }
    if (query.categoryId !== undefined) {
      list = list.filter((a) => a.categoryId === query.categoryId);
    }
    if (query.tag !== undefined) {
      list = list.filter((a) => a.tags.includes(query.tag));
    }
    return list;
  }

  findOne(id: string): StoredArticle {
    const article = this.store.articles.get(id);
    if (!article) {
      throw new NotFoundException();
    }
    return article;
  }

  create(dto: CreateArticleDto): StoredArticle {
    if (dto.authorId != null && !this.store.users.has(dto.authorId)) {
      throw new NotFoundException();
    }
    if (dto.categoryId != null && !this.store.categories.has(dto.categoryId)) {
      throw new NotFoundException();
    }

    const now = Date.now();
    const article: StoredArticle = {
      id: randomUUID(),
      title: dto.title,
      content: dto.content,
      status: dto.status ?? ArticleStatus.DRAFT,
      authorId: dto.authorId ?? null,
      categoryId: dto.categoryId ?? null,
      tags: dto.tags ?? [],
      createdAt: now,
      updatedAt: now,
    };
    this.store.articles.set(article.id, article);
    return article;
  }

  update(id: string, dto: UpdateArticleDto): StoredArticle {
    const article = this.store.articles.get(id);
    if (!article) {
      throw new NotFoundException();
    }

    if (dto.authorId !== undefined) {
      if (dto.authorId != null && !this.store.users.has(dto.authorId)) {
        throw new NotFoundException();
      }
      article.authorId = dto.authorId;
    }
    if (dto.categoryId !== undefined) {
      if (
        dto.categoryId != null &&
        !this.store.categories.has(dto.categoryId)
      ) {
        throw new NotFoundException();
      }
      article.categoryId = dto.categoryId;
    }
    if (dto.title !== undefined) {
      article.title = dto.title;
    }
    if (dto.content !== undefined) {
      article.content = dto.content;
    }
    if (dto.status !== undefined) {
      article.status = dto.status;
    }
    if (dto.tags !== undefined) {
      article.tags = dto.tags;
    }
    article.updatedAt = Date.now();
    return article;
  }

  remove(id: string): void {
    const article = this.store.articles.get(id);
    if (!article) {
      throw new NotFoundException();
    }

    for (const [commentId, comment] of this.store.comments.entries()) {
      if (comment.articleId === id) {
        this.store.comments.delete(commentId);
      }
    }

    this.store.articles.delete(id);
  }
}
