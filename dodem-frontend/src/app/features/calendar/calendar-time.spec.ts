import { describe, expect, it } from 'vitest';
import { wallClock } from './calendar-time';

describe('wallClock', () => {
  const fields = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];

  it('reads the clock of the target zone, independent of the browser zone', () => {
    expect(fields(wallClock('2027-01-01T18:00:00Z', 'Asia/Tokyo'))).toEqual([2027, 1, 2, 3, 0]);
    expect(fields(wallClock('2027-01-01T18:00:00Z', 'America/Los_Angeles'))).toEqual([2027, 1, 1, 10, 0]);
    expect(fields(wallClock('2027-01-01T18:00:00Z', 'UTC'))).toEqual([2027, 1, 1, 18, 0]);
  });
  it('treats midnight as hour 0, not 24', () => {
    expect(fields(wallClock('2027-03-05T00:00:00Z', 'UTC'))).toEqual([2027, 3, 5, 0, 0]);
  });
  it('follows daylight saving', () => {
    expect(fields(wallClock('2027-07-01T12:00:00Z', 'America/New_York'))).toEqual([2027, 7, 1, 8, 0]);
    expect(fields(wallClock('2027-01-01T12:00:00Z', 'America/New_York'))).toEqual([2027, 1, 1, 7, 0]);
  });
  it('falls back to the instant itself for a missing or bad zone', () => {
    const iso = '2027-01-01T18:00:00Z';
    expect(wallClock(iso, undefined).getTime()).toBe(new Date(iso).getTime());
    expect(wallClock(iso, 'Not/AZone').getTime()).toBe(new Date(iso).getTime());
  });
});
