import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UserRole } from '../common/enums/user-role.enum';
import { InMemoryStore, StoredUser } from '../database/in-memory.store';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';

export type PublicUser = Omit<StoredUser, 'password'>;

@Injectable()
export class UserService {
  constructor(private readonly store: InMemoryStore) {}

  private toPublic(user: StoredUser): PublicUser {
    return {
      id: user.id,
      login: user.login,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  findAll(): PublicUser[] {
    return [...this.store.users.values()].map((u) => this.toPublic(u));
  }

  findOne(id: string): PublicUser {
    const user = this.store.users.get(id);
    if (!user) {
      throw new NotFoundException();
    }
    return this.toPublic(user);
  }

  create(dto: CreateUserDto): PublicUser {
    const now = Date.now();
    const user: StoredUser = {
      id: randomUUID(),
      login: dto.login,
      password: dto.password,
      role: dto.role ?? UserRole.VIEWER,
      createdAt: now,
      updatedAt: now,
    };
    this.store.users.set(user.id, user);
    return this.toPublic(user);
  }

  updatePassword(id: string, dto: UpdatePasswordDto): PublicUser {
    const user = this.store.users.get(id);
    if (!user) {
      throw new NotFoundException();
    }
    if (user.password !== dto.oldPassword) {
      throw new ForbiddenException();
    }
    user.password = dto.newPassword;
    user.updatedAt = Date.now();
    return this.toPublic(user);
  }

  remove(id: string): void {
    const user = this.store.users.get(id);
    if (!user) {
      throw new NotFoundException();
    }

    for (const article of this.store.articles.values()) {
      if (article.authorId === id) {
        article.authorId = null;
        article.updatedAt = Date.now();
      }
    }

    for (const [commentId, comment] of this.store.comments.entries()) {
      if (comment.authorId === id) {
        this.store.comments.delete(commentId);
      }
    }

    this.store.users.delete(id);
  }
}
