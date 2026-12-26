import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { EventDto } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO instant -> value for <input type="datetime-local"> in the user's local time. */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value (local time) -> ISO UTC instant. */
export function fromLocalInput(v?: string | null): string | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** Wall-clock parts of an instant in a given IANA time zone. */
function zonedParts(ms: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { y: +p["year"], mo: +p["month"], d: +p["day"], h: +p["hour"], mi: +p["minute"], s: +p["second"] };
}
/** ISO instant -> datetime-local value showing the wall-clock time in the event time zone. */
export function toZonedInput(iso: string | null | undefined, tz: string): string {
  if (!iso) return "";
  const z = zonedParts(new Date(iso).getTime(), tz);
  return `${z.y}-${pad(z.mo)}-${pad(z.d)}T${pad(z.h)}:${pad(z.mi)}`;
}
/** datetime-local wall-clock value in the event time zone -> ISO UTC instant. */
export function fromZonedInput(v: string | null | undefined, tz: string): string | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v); if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let guess = wall;
  for (let i = 0; i < 2; i++) { const z = zonedParts(guess, tz); guess += wall - Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi, z.s) + 0; }
  return new Date(guess).toISOString();
}
export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export const allZones = (): string[] => { try { return (Intl as any).supportedValuesOf("timeZone"); } catch { return ["UTC", browserZone()]; } };

export function localDateKey(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

export const STATUS_FILTERS = ['DRAFT', 'PUBLISHED', 'UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'] as const;

/** Currency configured on the server (cached). */
@Injectable({ providedIn: 'root' })
export class PublicConfig {
  readonly currency = signal('USD');
  constructor() {
    inject(ApiService).get<{ currency: string }>('/public/config').subscribe({ next: c => this.currency.set(c.currency || 'USD'), error: () => undefined });
  }
}

/** Lifecycle actions on an event shared by the list and detail pages. Each toasts on success/failure. */
@Injectable({ providedIn: 'root' })
export class EventActions {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  private async run<T>(req: Observable<T>, ok: string): Promise<T | null> {
    try { const r = await firstValueFrom(req); this.toast.success(ok); return r ?? (true as unknown as T); }
    catch (e) { this.toast.error(errorMessage(e)); return null; }
  }
  feature(e: EventDto) { return this.run(this.api.put<EventDto>(`/events/${e.id}/featured`, { featured: !e.featured }), e.featured ? 'Removed from featured' : 'Event featured'); }
  publish(e: EventDto) { return this.run(this.api.post<EventDto>(`/events/${e.id}/publish`), 'Event published'); }
  async unpublish(e: EventDto) {
    const ok = await this.confirm.ask({ title: 'Unpublish event?', message: `"${e.title}" will no longer be visible to the public.`, confirmText: 'Unpublish' });
    return ok ? this.run(this.api.post<EventDto>(`/events/${e.id}/unpublish`), 'Event unpublished') : null;
  }
  duplicate(e: EventDto) { return this.run(this.api.post<EventDto>(`/events/${e.id}/duplicate`), 'Event duplicated as a draft'); }
  cancel(e: EventDto, reason: string) { return this.run(this.api.post<EventDto>(`/events/${e.id}/cancel`, { reason }), 'Event cancelled'); }
  async remove(e: EventDto): Promise<boolean> {
    const ok = await this.confirm.ask({ title: 'Delete event?', message: `"${e.title}" will be permanently deleted. This cannot be undone.`, confirmText: 'Delete', danger: true });
    if (!ok) return false;
    return (await this.run(this.api.delete(`/events/${e.id}`), 'Event deleted')) !== null;
  }
}
