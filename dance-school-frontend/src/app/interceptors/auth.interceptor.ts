import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

const protectedPrefixes = ['/api/admin/', '/api/student/', '/api/teacher/'];

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const needsToken = protectedPrefixes.some(prefix => request.url.startsWith(prefix));
  if (!needsToken) {
    return next(request);
  }

  const session = inject(AuthService).getActiveSession();
  if (!session) {
    return next(request);
  }

  return next(request.clone({
    setHeaders: { Authorization: `Bearer ${session.token}` },
  }));
};