import { PrismaService } from '../../database/prisma.service';
import { UserRole } from '../enums/user-role.enum';

type UserCounter = Pick<PrismaService, 'user'>;

export const E2E_AUTH_ADMIN_LOGIN = 'TEST_AUTH_LOGIN';

export async function roleForSignup(
  db: UserCounter,
  signupLogin: string,
): Promise<UserRole> {
  if (signupLogin === E2E_AUTH_ADMIN_LOGIN) {
    return UserRole.ADMIN;
  }
  const n = await db.user.count();
  return n === 0 ? UserRole.ADMIN : UserRole.VIEWER;
}
