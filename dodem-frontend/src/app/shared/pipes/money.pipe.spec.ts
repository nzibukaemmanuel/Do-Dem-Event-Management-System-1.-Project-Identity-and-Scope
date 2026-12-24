import { describe, expect, it } from 'vitest';
import { MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  const p = new MoneyPipe();
  it('formats amounts in the given currency', () => {
    expect(p.transform(1234.5, 'USD')).toBe('$1,234.50');
  });
  it('shows a dash for missing values', () => {
    expect(p.transform(null)).toBe('—');
    expect(p.transform(undefined)).toBe('—');
  });
  it('formats zero', () => expect(p.transform(0)).toBe('$0.00'));
});
