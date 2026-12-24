import { describe, expect, it } from 'vitest';
import { fromZonedInput, toZonedInput } from './event-helpers';

describe('time zone conversion', () => {
  it('interprets wall-clock time in the event zone (Accra = UTC)', () => {
    expect(fromZonedInput('2027-01-24T18:00', 'Africa/Accra')).toBe('2027-01-24T18:00:00.000Z');
  });
  it('handles zones with offsets, including DST', () => {
    expect(fromZonedInput('2027-01-06T19:00', 'America/Toronto')).toBe('2027-01-07T00:00:00.000Z'); // EST UTC-5
    expect(fromZonedInput('2027-07-06T19:00', 'America/Toronto')).toBe('2027-07-06T23:00:00.000Z'); // EDT UTC-4
    expect(fromZonedInput('2027-03-10T09:30', 'Asia/Kolkata')).toBe('2027-03-10T04:00:00.000Z');
  });
  it('round-trips', () => {
    for (const tz of ['UTC', 'America/Los_Angeles', 'Europe/Berlin', 'Australia/Sydney']) {
      const iso = fromZonedInput('2027-02-08T20:15', tz)!;
      expect(toZonedInput(iso, tz)).toBe('2027-02-08T20:15');
    }
  });
  it('returns empty/null for empty input', () => {
    expect(fromZonedInput('', 'UTC')).toBeNull();
    expect(toZonedInput(null, 'UTC')).toBe('');
  });
});
