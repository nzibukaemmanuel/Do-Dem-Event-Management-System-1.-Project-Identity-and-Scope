import { HttpErrorResponse } from '@angular/common/http';

/** Human-readable message from a backend ErrorResponse (or a network failure). */
export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'Cannot reach the server. Check your connection.';
    const b = e.error;
    if (b?.errors) return Object.values<string>(b.errors).join(' · ');
    if (b?.message) return b.message;
  }
  return fallback;
}
