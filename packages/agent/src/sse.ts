import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Collector } from './collector.js';
import type { PulseMessage } from './types.js';

const MAX_CLIENTS = 20;
const HEARTBEAT_MS = 15_000;
/** A dashboard that can't keep up (frozen tab, slow VPN) is dropped instead of buffering forever. */
const MAX_BUFFERED_BYTES = 1_000_000;

/**
 * Server-Sent Events: one long HTTP response that the server keeps writing to.
 * Wire format (text/event-stream):
 *
 *   id: 42
 *   event: request
 *   data: {"type":"request",...}
 *   <blank line>
 *
 * The browser's EventSource reconnects by itself and sends `Last-Event-ID: 42`, so we replay
 * only what it missed. Simpler than WebSockets: plain HTTP, one direction, works through proxies.
 */
export class SseHub {
  private readonly clients = new Set<ServerResponse>();
  private unsubscribe: (() => void) | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly collector: Collector,
    private readonly snapshot: () => unknown,
  ) {}

  get size(): number {
    return this.clients.size;
  }

  handle(req: IncomingMessage, res: ServerResponse, lastEventId: number | undefined): void {
    if (this.clients.size >= MAX_CLIENTS) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '10' });
      res.end('Too many dashboard connections');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // tell nginx not to buffer the stream
    });
    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true);
    req.socket.unref(); // an open dashboard tab must not stop the app from exiting

    res.write('retry: 3000\n\n');
    const canReplay = lastEventId !== undefined && lastEventId >= this.collector.oldestSeq() - 1;
    if (canReplay) {
      for (const m of this.collector.since(lastEventId)) res.write(format(m));
    } else {
      res.write(`id: ${this.collector.latestSeq}\nevent: snapshot\ndata: ${JSON.stringify(this.snapshot())}\n\n`);
    }

    this.clients.add(res);
    this.ensureRunning();
    const drop = (): void => {
      this.clients.delete(res);
      if (this.clients.size === 0) this.idle();
    };
    req.once('close', drop);
    res.once('close', drop);
  }

  private ensureRunning(): void {
    if (!this.unsubscribe) this.unsubscribe = this.collector.subscribe((m) => this.broadcast(m));
    if (!this.heartbeat) {
      // A comment line keeps proxies and load balancers from closing an idle connection.
      this.heartbeat = setInterval(() => this.writeAll(': ping\n\n'), HEARTBEAT_MS);
      this.heartbeat.unref();
    }
  }

  /** No dashboards open → stop listening, so the app pays zero serialisation cost. */
  private idle(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = undefined;
  }

  private broadcast(m: PulseMessage): void {
    if (this.clients.size) this.writeAll(format(m)); // stringify once for all clients
  }

  private writeAll(chunk: string): void {
    for (const res of this.clients) {
      if (res.writableLength > MAX_BUFFERED_BYTES) {
        this.clients.delete(res);
        res.destroy();
        continue;
      }
      res.write(chunk);
    }
    if (this.clients.size === 0) this.idle();
  }

  close(): void {
    for (const res of this.clients) res.end();
    this.clients.clear();
    this.idle();
  }
}

function format(m: PulseMessage): string {
  return `id: ${m.seq}\nevent: ${m.type}\ndata: ${JSON.stringify(m)}\n\n`;
}
