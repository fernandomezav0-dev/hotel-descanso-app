import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { evaluateAdminAccess, evaluateAuthAccess } from '../utils/access-rules';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.ensureHydrated();
  const decision = evaluateAuthAccess(user, state.url);
  if (decision.allow) return true;
  return router.createUrlTree([decision.redirectTo], { queryParams: decision.queryParams });
};

export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.ensureHydrated();
  const decision = evaluateAdminAccess(user, state.url);
  if (decision.allow) return true;
  return router.createUrlTree([decision.redirectTo], { queryParams: decision.queryParams });
};
