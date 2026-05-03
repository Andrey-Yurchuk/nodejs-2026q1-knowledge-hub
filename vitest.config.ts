import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const coverageInclude = [
  'src/user/user.service.ts',
  'src/article/article.service.ts',
  'src/auth/auth.service.ts',
  'src/auth/guards/jwt-auth.guard.ts',
  'src/auth/guards/rbac.guard.ts',
  'src/common/interceptors/logging.interceptor.ts',
];

export default defineConfig({
  plugins: [swc.vite()],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.unit.spec.ts'],
    pool: 'forks',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: coverageInclude,
      thresholds: {
        lines: 90,
        branches: 85,
        functions: 85,
        statements: 90,
      },
    },
  },
});
