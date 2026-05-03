export function isPublicRoute(path: string): boolean {
  if (path === '/') {
    return true;
  }
  if (
    path === '/auth/signup' ||
    path === '/auth/login' ||
    path === '/auth/refresh' ||
    path === '/auth/logout'
  ) {
    return true;
  }
  if (path === '/doc' || path.startsWith('/doc/')) {
    return true;
  }
  return false;
}
