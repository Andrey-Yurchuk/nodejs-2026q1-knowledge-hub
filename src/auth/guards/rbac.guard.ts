import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { isPublicRoute } from '../auth-path.util';
import { PrismaService } from '../../database/prisma.service';
import type { RequestUser } from './jwt-auth.guard';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: RequestUser }>();
    if (isPublicRoute(req.path)) {
      return true;
    }
    const user = req.user;
    if (!user) {
      return true;
    }

    const method = req.method;
    const path = req.path;

    if (method === 'GET') {
      return true;
    }

    if (user.role === 'admin') {
      return true;
    }

    if (path.startsWith('/category')) {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (path === '/user' && method === 'POST') {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (path.startsWith('/user/')) {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (path.startsWith('/article')) {
      await this.assertArticleMutation(req, method, path, user);
      return true;
    }

    if (path.startsWith('/comment')) {
      await this.assertCommentMutation(req, method, path, user);
      return true;
    }

    return true;
  }

  private async assertArticleMutation(
    req: Request,
    method: string,
    path: string,
    user: RequestUser,
  ): Promise<void> {
    if (user.role === 'viewer') {
      throw new ForbiddenException('Insufficient permissions');
    }
    if (user.role !== 'editor') {
      return;
    }
    if (path === '/article' && method === 'POST') {
      const body = req.body as { authorId?: string | null };
      if (body?.authorId !== user.userId) {
        throw new ForbiddenException('Insufficient permissions');
      }
      return;
    }
    const id = path.match(/^\/article\/([^/]+)$/)?.[1];
    if (!id) {
      return;
    }
    if (method === 'DELETE') {
      throw new ForbiddenException('Insufficient permissions');
    }
    if (method === 'PUT') {
      const article = await this.prisma.article.findUnique({ where: { id } });
      if (!article || article.authorId !== user.userId) {
        throw new ForbiddenException('Insufficient permissions');
      }
    }
  }

  private async assertCommentMutation(
    req: Request,
    method: string,
    path: string,
    user: RequestUser,
  ): Promise<void> {
    if (user.role === 'viewer') {
      throw new ForbiddenException('Insufficient permissions');
    }
    if (user.role !== 'editor') {
      return;
    }
    if (path === '/comment' && method === 'POST') {
      const body = req.body as { authorId?: string | null };
      if (body?.authorId !== user.userId) {
        throw new ForbiddenException('Insufficient permissions');
      }
      return;
    }
    const id = path.match(/^\/comment\/([^/]+)$/)?.[1];
    if (!id) {
      return;
    }
    if (method === 'DELETE') {
      const comment = await this.prisma.comment.findUnique({ where: { id } });
      if (!comment || comment.authorId !== user.userId) {
        throw new ForbiddenException('Insufficient permissions');
      }
    }
  }
}
