import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats an instant in an IANA time zone ("Africa/Accra"). Angular's own DatePipe only understands fixed
 * offsets and a few abbreviations, so it silently shows the wrong wall-clock time for zone ids.
 * Supported tokens: EEEE EEE MMM y d h mm a z — everything else is copied through as literal text.
 */
@Pipe({ name: 'zdate' })
export class ZonedDatePipe implements PipeTransform {
  transform(value: string | number | Date | null | undefined, format: string, timeZone?: string | null): string {
    if (value == null || value === '') return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    const tz = validZone(timeZone) ? timeZone! : 'UTC';
    const part = (o: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes) =>
      new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).formatToParts(d).find(p => p.type === type)?.value ?? '';
    const values: Record<string, () => string> = {
      EEEE: () => part({ weekday: 'long' }, 'weekday'),
      EEE: () => part({ weekday: 'short' }, 'weekday'),
      MMM: () => part({ month: 'short' }, 'month'),
      y: () => part({ year: 'numeric' }, 'year'),
      d: () => part({ day: 'numeric' }, 'day'),
      h: () => part({ hour: 'numeric', hour12: true }, 'hour'),
      mm: () => part({ minute: '2-digit' }, 'minute').padStart(2, '0'),
      a: () => part({ hour: 'numeric', hour12: true }, 'dayPeriod'),
      z: () => part({ timeZoneName: 'short' }, 'timeZoneName'),
    };
    return format.replace(/EEEE|EEE|MMM|mm|y|d|h|a|z/g, t => values[t]());
  }
}

function validZone(z?: string | null): boolean {
  if (!z) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; } catch { return false; }
}
