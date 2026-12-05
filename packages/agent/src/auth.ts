import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const SESSION_COOKIE = 'pulse_session';

const sha256 = (s: string): Buffer => createHash('sha256').update(s).digest();

/**
 * Constant-time string compare. A normal `===` stops at the first different character, so an attacker
 * can measure response times to guess a token one character at a time. `timingSafeEqual` always
 * compares every byte. Hashing first makes both sides 32 bytes, so the length is not leaked either.
 */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

/** Cookie value derived from the secret — the raw secret is never stored in the browser. */
export function sessionValue(secret: string): string {
  return createHmac('sha256', secret).update('spreadpulse-dashboard-session-v1').digest('base64url');
}

function readCookie(req: IncomingMessage, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

/**
 * - `ok`: no secret configured, or a valid Bearer token / session cookie.
 * - `login`: a valid `?token=` in the URL (EventSource and first page load can't send headers) —
 *   the server sets the session cookie and strips the token from the address bar.
 * - `denied`: anything else.
 */
export type AuthResult = 'ok' | 'login' | 'denied';

export function checkAuth(req: IncomingMessage, url: URL, secret: string | undefined): AuthResult {
  if (!secret) return 'ok';
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ') && safeEqual(auth.slice(7).trim(), secret)) return 'ok';
  const cookie = readCookie(req, SESSION_COOKIE);
  if (cookie && safeEqual(cookie, sessionValue(secret))) return 'ok';
  const token = url.searchParams.get('token');
  if (token && safeEqual(token, secret)) return 'login';
  return 'denied';
}

export function sessionCookie(secret: string): string {
  return `${SESSION_COOKIE}=${sessionValue(secret)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`;
}

/** Slows down token guessing: max 10 wrong tokens per IP per minute. Bounded map. */
export class FailureLimiter {
  private readonly hits = new Map<string, { count: number; start: number }>();

  constructor(private readonly max = 10, private readonly windowMs = 60_000) {}

  blocked(ip: string): boolean {
    const h = this.hits.get(ip);
    if (!h) return false;
    if (Date.now() - h.start > this.windowMs) {
      this.hits.delete(ip);
      return false;
    }
    return h.count >= this.max;
  }

  fail(ip: string): void {
    const t = Date.now();
    const h = this.hits.get(ip);
    if (!h || t - h.start > this.windowMs) {
      if (this.hits.size >= 1000) this.hits.clear();
      this.hits.set(ip, { count: 1, start: t });
    } else {
      h.count++;
    }
  }
}
