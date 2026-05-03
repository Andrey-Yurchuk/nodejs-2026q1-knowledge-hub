import { ConfigService } from '@nestjs/config';

export function jwtAccessSecret(config: ConfigService): string {
  return (
    config.get<string>('JWT_SECRET') ??
    config.get<string>('JWT_SECRET_KEY') ??
    'change-me-access'
  );
}

export function jwtRefreshSecret(config: ConfigService): string {
  return (
    config.get<string>('JWT_SECRET_REFRESH_KEY') ??
    config.get<string>('JWT_REFRESH_SECRET') ??
    'change-me-refresh'
  );
}
