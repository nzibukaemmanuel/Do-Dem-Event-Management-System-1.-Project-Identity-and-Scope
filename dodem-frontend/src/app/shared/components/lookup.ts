import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { EventDto, PageDto } from '../../core/models/api.models';

/** Loads the lookups shared by the organizer pages: event options and the platform currency. */
@Injectable({ providedIn: 'root' })
export class LookupService {
  private api = inject(ApiService);
  readonly events = signal<{ id: number; title: string }[]>([]);
  readonly currency = signal('USD');
  private loaded = false;

  load() {
    if (this.loaded) return;
    this.loaded = true;
    this.api.get<PageDto<EventDto>>('/events', { size: 100 }).subscribe({
      next: p => this.events.set(p.content.map(e => ({ id: e.id, title: e.title }))),
      error: () => { this.loaded = false; },
    });
    this.api.get<{ currency: string }>('/public/config').subscribe({ next: c => this.currency.set(c.currency || 'USD'), error: () => undefined });
  }
}

export function toNum(v: string | number | null | undefined): number | undefined {
  return v === null || v === undefined || v === '' ? undefined : Number(v);
}
