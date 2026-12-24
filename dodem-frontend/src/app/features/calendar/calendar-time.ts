/**
 * The calendar grid is laid out in plain local-date arithmetic. To show an event on the day and hour it has in
 * its own time zone (whatever zone the viewer's browser is in), each instant is converted to a "wall-clock" Date:
 * a Date whose local fields (year, month, day, hour, minute) equal the clock reading in the target zone.
 */
export function wallClock(instant: string | number | Date, timeZone?: string | null): Date {
  const d = new Date(instant);
  if (!timeZone || isNaN(d.getTime())) return d;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(d);
  } catch { return d; }
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return new Date(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'), d.getMilliseconds());
}
