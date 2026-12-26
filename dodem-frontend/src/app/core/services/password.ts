// No look-alike characters (0/O, 1/l/I), so it can be read out and typed.
const SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '#$%&*+-=?@'];

function pick(max: number): number {
  const buf = new Uint32Array(1), limit = 2 ** 32 - (2 ** 32 % max);
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % max;
}

/** A random temporary password with at least one character from every set. */
export function strongPassword(length = 16): string {
  const all = SETS.join('');
  const chars = SETS.map(s => s[pick(s.length)]);
  while (chars.length < length) chars.push(all[pick(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = pick(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
