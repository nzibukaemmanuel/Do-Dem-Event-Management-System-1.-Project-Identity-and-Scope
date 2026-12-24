import { describe, expect, it } from 'vitest';
import { ZonedDatePipe } from './zoned-date.pipe';

describe('ZonedDatePipe', () => {
  const pipe = new ZonedDatePipe();
  const t = '2027-01-01T18:00:00Z';

  it('shows wall-clock time in the given IANA zone', () => {
    expect(pipe.transform(t, 'MMM d, y h:mm a', 'Asia/Tokyo')).toBe('Jan 2, 2027 3:00 AM');
    expect(pipe.transform(t, 'MMM d, y h:mm a', 'America/Los_Angeles')).toBe('Jan 1, 2027 10:00 AM');
    expect(pipe.transform(t, 'h:mm a', 'Africa/Accra')).toBe('6:00 PM');
  });
  it('supports weekday names and the zone label', () => {
    expect(pipe.transform(t, 'EEEE, MMM d, y', 'Asia/Tokyo')).toBe('Saturday, Jan 2, 2027');
    expect(pipe.transform(t, 'EEE', 'UTC')).toBe('Fri');
    expect(pipe.transform(t, 'h:mm a z', 'UTC')).toMatch(/^6:00 PM UTC$/);
  });
  it('keeps literal separators and pads minutes', () => {
    expect(pipe.transform('2027-03-05T09:05:00Z', 'EEE, MMM d, y · h:mm a', 'UTC')).toBe('Fri, Mar 5, 2027 · 9:05 AM');
  });
  it('follows daylight saving of the zone', () => {
    expect(pipe.transform('2027-07-01T12:00:00Z', 'h:mm a', 'America/New_York')).toBe('8:00 AM');
    expect(pipe.transform('2027-01-01T12:00:00Z', 'h:mm a', 'America/New_York')).toBe('7:00 AM');
  });
  it('falls back to UTC for an unknown zone and is empty for no value', () => {
    expect(pipe.transform(t, 'h:mm a', 'Not/AZone')).toBe('6:00 PM');
    expect(pipe.transform(null, 'h:mm a', 'UTC')).toBe('');
    expect(pipe.transform('garbage', 'h:mm a', 'UTC')).toBe('');
  });
});
