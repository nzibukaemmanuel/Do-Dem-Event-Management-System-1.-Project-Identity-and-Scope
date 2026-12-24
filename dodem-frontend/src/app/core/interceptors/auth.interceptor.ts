import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../authentication/auth.service';

const isAuthCall = (url: string) => url.includes('/api/auth/');

/** Adds the JWT; on a 401 refreshes once and replays the request, otherwise signs the user out. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const withToken = (r: HttpRequest<unknown>) =>
    auth.accessToken && r.url.startsWith('/api') && !isAuthCall(r.url)
      ? r.clone({ setHeaders: { Authorization: `Bearer ${auth.accessToken}` } }) : r;

  return next(withToken(req)).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status !== 401 || isAuthCall(req.url) || !auth.refreshToken) return throwError(() => err);
      return auth.refresh().pipe(
        switchMap(() => next(withToken(req))),
        catchError(e => { auth.logout(); return throwError(() => e); }));
    }));
};
