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
