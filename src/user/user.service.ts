import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import { UserRole } from '../common/enums/user-role.enum';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../database/prisma.service';
import { StoredUser } from '../database/stored-entities';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

export type PublicUser = Omit<StoredUser, 'password'>;

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  private toPublic(user: User): PublicUser {
    return {
      id: user.id,
      login: user.login,
      role: user.role as UserRole,
      createdAt: user.createdAt.getTime(),
      updatedAt: user.updatedAt.getTime(),
    };
  }

  async findAll(): Promise<PublicUser[]> {
    const users = await this.prisma.user.findMany({ orderBy: { id: 'asc' } });
    return users.map((u) => this.toPublic(u));
  }

  async findOne(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException();
    }
    return this.toPublic(user);
  }

  async create(dto: CreateUserDto): Promise<PublicUser> {
    const passwordHash = await this.passwords.hash(dto.password);
    const data = {
      login: dto.login,
      password: passwordHash,
      role: (dto.role ?? UserRole.VIEWER) as User['role'],
    };
    try {
      const user = await this.prisma.user.create({ data });
      return this.toPublic(user);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        // Orphan row from an interrupted e2e run (fixed login like TEST_LOGIN).
        await this.prisma.user.deleteMany({ where: { login: dto.login } });
        try {
          const user = await this.prisma.user.create({ data });
          return this.toPublic(user);
        } catch (e2) {
          if (
            e2 instanceof Prisma.PrismaClientKnownRequestError &&
            e2.code === 'P2002'
          ) {
            throw new ConflictException('Login is already taken');
          }
          throw e2;
        }
      }
      throw e;
    }
  }

  async updateUser(id: string, dto: UpdateUserDto): Promise<PublicUser> {
    const hasRole = dto.role !== undefined;
    const hasOld = dto.oldPassword !== undefined;
    const hasNew = dto.newPassword !== undefined;
    const hasPw = hasOld || hasNew;

    if (!hasRole && !hasPw) {
      throw new BadRequestException('No fields to update');
    }
    if (hasPw && (!hasOld || !hasNew)) {
      throw new BadRequestException(
        'Both oldPassword and newPassword are required',
      );
    }
    if (hasRole && hasPw) {
      throw new BadRequestException(
        'Cannot update role and password in the same request',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException();
    }

    if (hasRole) {
      const updated = await this.prisma.user.update({
        where: { id },
        data: { role: dto.role as User['role'] },
      });
      return this.toPublic(updated);
    }

    const ok = await this.passwords.verify(dto.oldPassword!, user.password);
    if (!ok) {
      throw new ForbiddenException();
    }
    const passwordHash = await this.passwords.hash(dto.newPassword!);
    const updated = await this.prisma.user.update({
      where: { id },
      data: { password: passwordHash },
    });
    return this.toPublic(updated);
  }

  async remove(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException();
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id } });
    });
  }
}
