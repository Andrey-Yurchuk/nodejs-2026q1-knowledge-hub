import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import {
  sign,
  verify,
  TokenExpiredError,
  JsonWebTokenError,
  SignOptions,
  JwtPayload,
} from 'jsonwebtoken';
import { roleForSignup } from '../common/utils/signup-default-role.util';
import { UserRole } from '../common/enums/user-role.enum';
import { PrismaService } from '../database/prisma.service';
import { jwtRefreshSecret } from './jwt-secrets.util';
import { PasswordService } from './password.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { RefreshDto } from './dto/refresh.dto';
import { PublicUser } from '../user/user.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
  ) {}

  private toPublic(user: {
    id: string;
    login: string;
    role: string;
    createdAt: Date;
    updatedAt: Date;
  }): PublicUser {
    return {
      id: user.id,
      login: user.login,
      role: user.role as UserRole,
      createdAt: user.createdAt.getTime(),
      updatedAt: user.updatedAt.getTime(),
    };
  }

  private signAccessToken(user: {
    id: string;
    login: string;
    role: string;
  }): string {
    const payload = {
      userId: user.id,
      login: user.login,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }

  private signRefreshToken(user: {
    id: string;
    login: string;
    role: string;
  }): string {
    const payload = {
      userId: user.id,
      login: user.login,
      role: user.role,
    };
    const secret = jwtRefreshSecret(this.config);
    const expiresIn =
      this.config.get<string>('JWT_REFRESH_TTL') ??
      this.config.get<string>('TOKEN_REFRESH_EXPIRE_TIME') ??
      '7d';
    return sign(payload, secret, { expiresIn } as SignOptions);
  }

  private refreshTokenHash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private verifyRefreshToken(token: string): {
    userId: string;
    login: string;
    role: string;
    exp: number;
  } {
    const secret = jwtRefreshSecret(this.config);
    try {
      const decoded = verify(token, secret) as JwtPayload & {
        userId: string;
        login: string;
        role: string;
      };
      if (
        !decoded?.userId ||
        !decoded?.login ||
        !decoded?.role ||
        typeof decoded.userId !== 'string' ||
        typeof decoded.exp !== 'number'
      ) {
        throw new ForbiddenException('Invalid refresh token');
      }
      return {
        userId: decoded.userId,
        login: decoded.login,
        role: decoded.role,
        exp: decoded.exp,
      };
    } catch (e) {
      if (e instanceof TokenExpiredError || e instanceof JsonWebTokenError) {
        throw new ForbiddenException('Invalid refresh token');
      }
      throw e;
    }
  }

  private async assertRefreshNotRevoked(token: string): Promise<void> {
    const hash = this.refreshTokenHash(token);
    const revoked = await this.prisma.revokedRefreshToken.findUnique({
      where: { tokenHash: hash },
    });
    if (revoked) {
      throw new ForbiddenException('Invalid refresh token');
    }
  }

  async signup(dto: SignupDto): Promise<PublicUser> {
    try {
      const passwordHash = await this.passwords.hash(dto.password);
      const user = await this.prisma.$transaction(async (tx) => {
        const role = await roleForSignup(tx, dto.login);
        return tx.user.create({
          data: {
            login: dto.login,
            password: passwordHash,
            role: role as User['role'],
          },
        });
      });
      return this.toPublic(user);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException('Login is already taken');
      }
      throw e;
    }
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { login: dto.login },
    });
    if (!user) {
      throw new ForbiddenException('Invalid credentials');
    }
    const ok = await this.passwords.verify(dto.password, user.password);
    if (!ok) {
      throw new ForbiddenException('Invalid credentials');
    }
    return {
      accessToken: this.signAccessToken(user),
      refreshToken: this.signRefreshToken(user),
    };
  }

  async refresh(
    dto: RefreshDto,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    if (dto.refreshToken === undefined || dto.refreshToken === '') {
      throw new UnauthorizedException('Refresh token is required');
    }
    const payload = this.verifyRefreshToken(dto.refreshToken);
    await this.assertRefreshNotRevoked(dto.refreshToken);
    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
    });
    if (!user || user.login !== payload.login) {
      throw new ForbiddenException('Invalid refresh token');
    }
    return {
      accessToken: this.signAccessToken(user),
      refreshToken: this.signRefreshToken(user),
    };
  }

  async logout(dto: RefreshDto): Promise<{ success: true }> {
    if (dto.refreshToken === undefined || dto.refreshToken === '') {
      throw new UnauthorizedException('Refresh token is required');
    }
    const payload = this.verifyRefreshToken(dto.refreshToken);
    const hash = this.refreshTokenHash(dto.refreshToken);
    try {
      await this.prisma.revokedRefreshToken.create({
        data: {
          tokenHash: hash,
          expiresAt: new Date(payload.exp * 1000),
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        return { success: true };
      }
      throw e;
    }
    return { success: true };
  }
}
