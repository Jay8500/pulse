import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Advice } from './advisor.js';
import { normalizeIp } from './net.js';
import {
  authBurstAdvice,
  authNoRateLimitAdvice,
  corsPreflightAdvice,
  corsReflectAdvice,
  corsWildcardAdvice,
  missingHeadersAdvice,
  poweredByAdvice,
  rateLimitBurstAdvice,
} from './security-advice.js';
import type { CheckStatus, RequestEvent, SecurityCheck, SecurityReport } from './types.js';

export type Raise = (
  advice: Advice,
  key: string,
  extra?: { route?: string; requestId?: string },
  cooldownMs?: number,
) => void;

/** Config problems don't change between requests — remind every 10 minutes, not every minute. */
const CONFIG_COOLDOWN_MS = 10 * 60_000;

const WINDOW_MS = 60_000;
const AUTH_ROUTE = /(^|\/)(login|log-in|signin|sign-in|signup|sign-up|register|auth|oauth|token|otp|verify|password|reset)(\/|$)/i;
const RATE_LIMIT_HEADERS = ['ratelimit', 'ratelimit-policy', 'ratelimit-limit', 'x-ratelimit-limit', 'retry-after'];
const SECURITY_HEADERS = ['x-content-type-options', 'x-frame-options', 'strict-transport-security', 'content-security-policy'];

function headerString(res: ServerResponse, name: string): string | undefined {
  const v = res.getHeader(name);
  if (v === undefined) return undefined;
  return Array.isArray(v) ? v.join(', ') : String(v);
}

/**
 * Passive security audit: looks only at response headers + status codes the app already produced.
 * Never sends traffic, never reads bodies. O(1) per request with bounded maps.
 */
export class SecurityAuditor {
  private responses = 0;
  private lastMissing: string[] | undefined;
  private poweredBy: string | undefined;
  private cors: { status: CheckStatus; detail: string } = { status: 'unknown', detail: 'No cross-origin requests seen yet.' };
  private readonly reflected = new Set<string>();
  private readonly authRoutes = new Map<string, { count: number; limited: boolean }>();
  private anyRateLimit = false;
  private readonly authFails = new Map<string, { count: number; start: number }>();
  private window429 = { count: 0, start: Date.now() };

  constructor(private readonly raise: Raise) {}

  inspect(req: IncomingMessage, res: ServerResponse, e: RequestEvent): void {
    if (e.aborted) return;
    this.responses++;
    const key = `${e.method} ${e.route}`;
    const extra = { route: key, requestId: e.id };

    // 1) Helmet-style headers (skip OPTIONS / redirects / 304 — they rarely carry them)
    if (e.method !== 'OPTIONS' && e.status < 300) {
      const missing = SECURITY_HEADERS.filter((h) => res.getHeader(h) === undefined);
      this.lastMissing = missing;
      // only the important pair decides the alert: nosniff + some anti-framing
      const weak = missing.includes('x-content-type-options') ||
        (missing.includes('x-frame-options') && missing.includes('content-security-policy'));
      if (weak) this.raise(missingHeadersAdvice(missing, key), 'app', extra, CONFIG_COOLDOWN_MS);
    }

    // 2) X-Powered-By
    const powered = headerString(res, 'x-powered-by');
    this.poweredBy = powered;
    if (powered) this.raise(poweredByAdvice(powered), 'app', {}, CONFIG_COOLDOWN_MS);

    // 3) CORS
    this.inspectCors(req, res, e, key, extra);

    // 4) Rate limiting on auth routes
    const limited = RATE_LIMIT_HEADERS.some((h) => res.getHeader(h) !== undefined) || e.status === 429;
    if (limited) this.anyRateLimit = true;
    if (AUTH_ROUTE.test(e.path)) {
      let r = this.authRoutes.get(key);
      if (!r && this.authRoutes.size < 100) {
        r = { count: 0, limited: false };
        this.authRoutes.set(key, r);
      }
      if (r) {
        r.count++;
        if (limited) r.limited = true;
        if (!r.limited && r.count >= 5) this.raise(authNoRateLimitAdvice(key, r.count), key, extra, CONFIG_COOLDOWN_MS);
      }
    }

    // 5) 401/403 bursts per IP
    if (e.status === 401 || e.status === 403) {
      const ip = normalizeIp(e.ip) || 'unknown';
      const t = Date.now();
      let f = this.authFails.get(ip);
      if (!f || t - f.start > WINDOW_MS) {
        if (!f && this.authFails.size >= 1000) this.pruneAuthFails(t);
        f = { count: 0, start: t };
        this.authFails.set(ip, f);
      }
      f.count++;
      if (f.count >= 10) this.raise(authBurstAdvice(ip, f.count), ip, extra);
    }

    // 6) 429 bursts
    if (e.status === 429) {
      const t = Date.now();
      if (t - this.window429.start > WINDOW_MS) this.window429 = { count: 0, start: t };
      this.window429.count++;
      if (this.window429.count >= 20) this.raise(rateLimitBurstAdvice(this.window429.count), 'app');
    }
  }

  private inspectCors(
    req: IncomingMessage,
    res: ServerResponse,
    e: RequestEvent,
    key: string,
    extra: { route: string; requestId: string },
  ): void {
    const origin = e.client.origin;
    if (!origin) return;
    const acao = headerString(res, 'access-control-allow-origin');
    const credentials = headerString(res, 'access-control-allow-credentials') === 'true';
    const preflight = req.method === 'OPTIONS' && req.headers['access-control-request-method'] !== undefined;

    if (preflight && !acao) {
      this.setCors('warn', `Preflight from ${origin} to ${key} got ${e.status} with no CORS headers.`);
      this.raise(corsPreflightAdvice(origin, key, e.status), `${origin}|${key}`, extra);
      return;
    }
    if (acao && acao === origin && credentials && origin !== 'null') {
      if (this.reflected.size < 20) this.reflected.add(origin);
      if (this.reflected.size >= 3) {
        this.setCors('fail', `Echoes ${this.reflected.size} different origins with credentials.`);
        this.raise(corsReflectAdvice([...this.reflected]), 'app', extra);
        return;
      }
    }
    if (acao === '*') {
      this.setCors('warn', 'Access-Control-Allow-Origin: * — any website can read responses.');
      this.raise(corsWildcardAdvice(key), 'app', extra, CONFIG_COOLDOWN_MS);
    } else if (acao) {
      this.setCors('pass', `Specific origin allowed (${acao}).`);
    }
  }

  /** The CORS verdict only ever gets worse: a later good response must not hide an earlier problem. */
  private setCors(status: CheckStatus, detail: string): void {
    const rank: Record<CheckStatus, number> = { unknown: 0, pass: 1, warn: 2, fail: 3 };
    if (rank[status] >= rank[this.cors.status]) this.cors = { status, detail };
  }

  private pruneAuthFails(t: number): void {
    for (const [ip, f] of this.authFails) if (t - f.start > WINDOW_MS) this.authFails.delete(ip);
    if (this.authFails.size >= 1000) this.authFails.clear();
  }

  report(): SecurityReport {
    const t = Date.now();
    const checks: SecurityCheck[] = [];

    const missing = this.lastMissing;
    checks.push({
      id: 'security-headers',
      title: 'Security headers (Helmet)',
      status: missing === undefined ? 'unknown' : missing.length === 0 ? 'pass' : missing.includes('x-content-type-options') ? 'fail' : 'warn',
      detail: missing === undefined
        ? 'No successful responses seen yet.'
        : missing.length === 0 ? 'All key headers present.' : `Missing: ${missing.join(', ')}.`,
    });
    checks.push({
      id: 'x-powered-by',
      title: 'X-Powered-By hidden',
      status: this.responses === 0 ? 'unknown' : this.poweredBy ? 'warn' : 'pass',
      detail: this.poweredBy ? `Sends "X-Powered-By: ${this.poweredBy}".` : 'Header not sent.',
    });
    checks.push({ id: 'cors', title: 'CORS policy', ...this.cors });

    const unprotected = [...this.authRoutes].filter(([, r]) => !r.limited && r.count >= 5).map(([k]) => k);
    checks.push({
      id: 'rate-limit',
      title: 'Rate limiting',
      status: unprotected.length ? 'fail' : this.anyRateLimit ? 'pass' : this.authRoutes.size ? 'warn' : 'unknown',
      detail: unprotected.length
        ? `No limit on: ${unprotected.slice(0, 3).join(', ')}.`
        : this.anyRateLimit ? 'RateLimit headers seen.' : 'No RateLimit headers seen yet.',
    });

    const authFailures = [...this.authFails]
      .filter(([, f]) => t - f.start <= WINDOW_MS)
      .map(([ip, f]) => ({ ip, count: f.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const rateLimited = t - this.window429.start <= WINDOW_MS ? this.window429.count : 0;
    return { checks, authFailures, rateLimited };
  }
}
