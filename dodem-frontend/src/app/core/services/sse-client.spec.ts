import { describe, expect, it } from 'vitest';
import { parseSse } from './sse-client';

describe('parseSse', () => {
  it('parses complete events and keeps the partial remainder', () => {
    const r = parseSse('event: ready\ndata: ok\n\nevent: notification\ndata: {"id":1}\n\nevent: part');
    expect(r.events).toEqual([{ event: 'ready', data: 'ok' }, { event: 'notification', data: '{"id":1}' }]);
    expect(r.rest).toBe('event: part');
  });
  it('ignores keep-alive comments and defaults the event name', () => {
    const r = parseSse(': keep-alive\n\ndata: hi\n\n');
    expect(r.events).toEqual([{ event: 'message', data: 'hi' }]);
  });
  it('handles CRLF and multi-line data', () => {
    expect(parseSse('data: a\r\ndata: b\r\n\r\n').events[0].data).toBe('a\nb');
  });
});
