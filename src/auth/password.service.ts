import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordService {
  constructor(private readonly config: ConfigService) {}

  private saltRounds(): number {
    const n = Number(this.config.get<string>('CRYPT_SALT') ?? 10);
    return Number.isFinite(n) && n > 0 ? n : 10;
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.saltRounds());
  }

  verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
