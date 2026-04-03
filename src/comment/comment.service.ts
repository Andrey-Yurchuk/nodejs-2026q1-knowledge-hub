import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InMemoryStore, StoredComment } from '../database/in-memory.store';
import { CreateCommentDto } from './dto/create-comment.dto';

@Injectable()
export class CommentService {
  constructor(private readonly store: InMemoryStore) {}

  findByArticleId(articleId: string): StoredComment[] {
    return [...this.store.comments.values()].filter(
      (c) => c.articleId === articleId,
    );
  }

  findOne(id: string): StoredComment {
    const comment = this.store.comments.get(id);
    if (!comment) {
      throw new NotFoundException();
    }
    return comment;
  }

  create(dto: CreateCommentDto): StoredComment {
    if (!this.store.articles.has(dto.articleId)) {
      throw new UnprocessableEntityException();
    }
    if (dto.authorId != null && !this.store.users.has(dto.authorId)) {
      throw new NotFoundException();
    }

    const comment: StoredComment = {
      id: randomUUID(),
      content: dto.content,
      articleId: dto.articleId,
      authorId: dto.authorId ?? null,
      createdAt: Date.now(),
    };
    this.store.comments.set(comment.id, comment);
    return comment;
  }

  remove(id: string): void {
    const comment = this.store.comments.get(id);
    if (!comment) {
      throw new NotFoundException();
    }
    this.store.comments.delete(id);
  }
}
