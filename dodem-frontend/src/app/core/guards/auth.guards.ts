import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../authentication/auth.service';
import { Role } from '../models/api.models';

/** UX-only guard. The backend enforces the real authorization on every endpoint. */
export const authGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? true : inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** A temporary password must be replaced before anything else in the workspace opens. */
export const passwordChangeGuard: CanActivateFn = (_r, state) => {
  const mustChange = inject(AuthService).user()?.mustChangePassword;
  return mustChange && !state.url.startsWith('/app/settings') ? inject(Router).createUrlTree(['/app/settings']) : true;
};

export const roleGuard = (...roles: Role[]): CanActivateFn => () => {
  const auth = inject(AuthService);
  return auth.hasRole(...roles) ? true : inject(Router).createUrlTree([auth.homeFor(auth.role())]);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? inject(Router).createUrlTree([auth.homeFor(auth.role())]) : true;
};
