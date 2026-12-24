/**
 * Minimal Server-Sent-Events client over fetch(). The browser's EventSource cannot send an
 * Authorization header, so the stream is read manually. Reconnects with back-off until closed.
 */
export interface SseHandle { close(): void; }

/** Splits a raw SSE buffer into complete events; returns the unparsed remainder. */
export function parseSse(buffer: string): { events: { event: string; data: string }[]; rest: string } {
  const events: { event: string; data: string }[] = [];
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  for (const block of blocks) {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith(':') || !line) continue;           // comment / keep-alive
      const i = line.indexOf(':');
      const field = i < 0 ? line : line.slice(0, i);
      const value = i < 0 ? '' : line.slice(i + 1).replace(/^ /, '');
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length) events.push({ event, data: data.join('\n') });
  }
  return { events, rest };
}

export function openSse(url: string, token: () => string | null,
                        onEvent: (event: string, data: string) => void,
                        onState: (connected: boolean) => void = () => undefined): SseHandle {
  let closed = false;
  let controller: AbortController | null = null;
  let delay = 1000;

  const run = async () => {
    while (!closed) {
      controller = new AbortController();
      try {
        const t = token();
        if (!t) break;
        const res = await fetch(url, { headers: { Authorization: `Bearer ${t}`, Accept: 'text/event-stream' }, signal: controller.signal });
        if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
        onState(true); delay = 1000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parsed = parseSse(buf);
          buf = parsed.rest;
          parsed.events.forEach(e => onEvent(e.event, e.data));
        }
      } catch { /* network error or abort: fall through to reconnect */ }
      onState(false);
      if (closed) break;
      await new Promise(r => setTimeout(r, delay));
      delay = Math.min(delay * 2, 30_000);
    }
  };
  void run();
  return { close() { closed = true; controller?.abort(); } };
}
