import { Injectable } from '@nestjs/common';
import { UserRole } from '../common/enums/user-role.enum';
import { ArticleStatus } from '../common/enums/article-status.enum';

export interface StoredUser {
  id: string;
  login: string;
  password: string;
  role: UserRole;
  createdAt: number;
  updatedAt: number;
}

export interface StoredCategory {
  id: string;
  name: string;
  description: string;
}

export interface StoredArticle {
  id: string;
  title: string;
  content: string;
  status: ArticleStatus;
  authorId: string | null;
  categoryId: string | null;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface StoredComment {
  id: string;
  content: string;
  articleId: string;
  authorId: string | null;
  createdAt: number;
}

@Injectable()
export class InMemoryStore {
  readonly users = new Map<string, StoredUser>();
  readonly categories = new Map<string, StoredCategory>();
  readonly articles = new Map<string, StoredArticle>();
  readonly comments = new Map<string, StoredComment>();
}
