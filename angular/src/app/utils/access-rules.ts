export interface AccessUser {
  id: number | string;
  role: 'guest' | 'admin';
  guestId: number | null;
  username?: string;
  email?: string;
  name: string;
}

export type GuardDecision =
  | { allow: true }
  | { allow: false; redirectTo: '/ingresar' | '/'; queryParams?: { next: string } };

export function evaluateAuthAccess(user: AccessUser | null, targetUrl: string): GuardDecision {
  if (user) {
    return { allow: true };
  }
  return {
    allow: false,
    redirectTo: '/ingresar',
    queryParams: { next: targetUrl },
  };
}

export function evaluateAdminAccess(user: AccessUser | null, targetUrl: string): GuardDecision {
  if (!user) {
    return {
      allow: false,
      redirectTo: '/ingresar',
      queryParams: { next: targetUrl },
    };
  }
  if (user.role === 'admin') {
    return { allow: true };
  }
  return { allow: false, redirectTo: '/' };
}

const ADMIN_ROUTES = ['/admin', '/reservas', '/huespedes', '/habitaciones-admin', '/rendimiento'];

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function resolveSafeRedirect(nextParam: string, role: 'guest' | 'admin'): string {
  if (
    nextParam &&
    !hasControlChars(nextParam) &&
    nextParam.startsWith('/') &&
    !nextParam.startsWith('//') &&
    !nextParam.startsWith('/\\')
  ) {
    const nextPath = nextParam.split('?')[0].split('#')[0];
    if (nextPath === '/ingresar' || nextPath.startsWith('/ingresar/')) {
      return role === 'admin' ? '/admin' : '/mis-reservas';
    }
    const isAdminTarget = ADMIN_ROUTES.some(
      prefix => nextPath === prefix || nextPath.startsWith(`${prefix}/`),
    );
    if (isAdminTarget && role !== 'admin') {
      return '/mis-reservas';
    }
    return nextParam;
  }
  return role === 'admin' ? '/admin' : '/mis-reservas';
}
