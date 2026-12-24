import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Query = Record<string, string | number | boolean | null | undefined>;

/** Thin typed wrapper over HttpClient. All backend calls go through /api (proxied in dev, Nginx in prod). */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  static params(q?: Query): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q ?? {})) if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    return p;
  }
  get<T>(url: string, q?: Query): Observable<T> { return this.http.get<T>('/api' + url, { params: ApiService.params(q) }); }
  post<T>(url: string, body?: unknown, q?: Query): Observable<T> { return this.http.post<T>('/api' + url, body ?? {}, { params: ApiService.params(q) }); }
  put<T>(url: string, body?: unknown): Observable<T> { return this.http.put<T>('/api' + url, body ?? {}); }
  patch<T>(url: string, body?: unknown): Observable<T> { return this.http.patch<T>('/api' + url, body ?? {}); }
  delete<T = void>(url: string): Observable<T> { return this.http.delete<T>('/api' + url); }
  upload<T>(url: string, form: FormData): Observable<T> { return this.http.post<T>('/api' + url, form); }

  /** Authenticated file download (PDF/CSV) -> triggers a browser save. */
  download(url: string, q?: Query, fallbackName = 'download'): void {
    this.http.get('/api' + url, { params: ApiService.params(q), responseType: 'blob', observe: 'response' }).subscribe(res => {
      const cd = res.headers.get('Content-Disposition') ?? '';
      const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(res.body as Blob);
      a.download = m ? decodeURIComponent(m[1]) : fallbackName;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  /** Authenticated blob -> object URL (e.g. to print a PDF). */
  blobUrl(url: string, q?: Query): Observable<string> {
    return new Observable(sub => {
      this.http.get('/api' + url, { params: ApiService.params(q), responseType: 'blob' }).subscribe({
        next: b => { sub.next(URL.createObjectURL(b)); sub.complete(); }, error: e => sub.error(e),
      });
    });
  }
}
