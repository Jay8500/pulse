import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { nodePulse, dashboardReady, closePulse, getCollector, VERSION } from '@spreadapps/node-pulse';
// internal helpers, tested directly
import { ipMatches, isIpAllowed, isLocalHostHeader, normalizeIp, allowsRemote } from '../dist/esm/net.js';
import { safeJoin } from '../dist/esm/static.js';

const SECRET = 'test-secret-0123456789';
const BEARER = { authorization: `Bearer ${SECRET}` };
// uiDir points nowhere so these tests always exercise the built-in fallback page, built UI or not.
const pulse = nodePulse({
  port: 0, secret: SECRET, silent: true, sampleIntervalMs: 60_000, slowRequestMs: 10_000,
  uiDir: join(tmpdir(), 'node-pulse-no-ui-here'),
});
const info = await dashboardReady();
const dash = `http://127.0.0.1:${info.port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The "user's app": no Helmet, X-Powered-By on, a login that always fails, a reflecting CORS route.
const app = http.createServer((req, res) =>
  pulse(req, res, () => {
    res.setHeader('X-Powered-By', 'Express');
    const path = req.url.split('?')[0];
    if (path === '/login') { res.statusCode = 401; return res.end('nope'); }
    if (path === '/reflect') {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      return res.end('ok');
    }
    if (req.method === 'OPTIONS') { res.statusCode = 404; return res.end(); } // CORS not configured
    res.end('ok');
  }),
);
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const appUrl = `http://127.0.0.1:${app.address().port}`;

after(async () => {
  app.close();
  await closePulse();
});

async function openSse(headers) {
  const ac = new AbortController();
  const res = await fetch(`${dash}/sse`, { headers, signal: ac.signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  return {
    res,
    get text() { return buf; },
    async waitFor(needle, ms = 3000) {
      const timeout = sleep(ms).then(() => { throw new Error(`timeout waiting for ${needle}; got: ${buf.slice(-300)}`); });
      const read = (async () => {
        while (!buf.includes(needle)) {
          const { value, done } = await reader.read();
          if (done) throw new Error('stream ended');
          buf += decoder.decode(value, { stream: true });
        }
      })();
      await Promise.race([read, timeout]);
    },
    close() { ac.abort(); },
  };
}

test('VERSION matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
});

test('dashboard binds to loopback on the requested port', () => {
  assert.equal(info.host, '127.0.0.1');
  assert.ok(info.port > 0);
});

test('API needs the secret: 401 without, 200 with Bearer', async () => {
  const denied = await fetch(`${dash}/api/snapshot`);
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get('x-frame-options'), 'DENY');
  const ok = await fetch(`${dash}/api/snapshot`, { headers: BEARER });
  assert.equal(ok.status, 200);
  const snap = await ok.json();
  assert.equal(snap.version, VERSION);
  assert.equal(snap.options.secret, undefined, 'secret never leaves the server');
  assert.equal(snap.options.allowIps, undefined);
});

test('?token= signs in with an HttpOnly cookie and strips the token from the URL', async () => {
  const res = await fetch(`${dash}/dashboard?token=${SECRET}&tab=2`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/dashboard?tab=2');
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.ok(!cookie.includes(SECRET), 'cookie holds an HMAC, not the secret');

  const page = await fetch(`${dash}/dashboard`, { headers: { cookie: cookie.split(';')[0] } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'nonce-/);
  assert.match(await page.text(), /Node Pulse/);
});

test('/api/stats returns aggregates only (no event log)', async () => {
  await fetch(`${appUrl}/stats-check/5`);
  await sleep(20);
  const res = await fetch(`${dash}/api/stats`, { headers: BEARER });
  assert.equal(res.status, 200);
  const stats = await res.json();
  assert.ok(Array.isArray(stats.routes) && stats.routes.some((r) => r.route === '/stats-check/:id'));
  assert.ok(Array.isArray(stats.security.checks));
  assert.equal(stats.events, undefined);
  assert.equal(typeof stats.process.uptimeS, 'number');
});

test('non-GET methods are rejected', async () => {
  const res = await fetch(`${dash}/api/snapshot`, { method: 'POST', headers: BEARER });
  assert.equal(res.status, 405);
});

test('SSE: snapshot first, then live events, then replay after reconnect', async () => {
  const sse = await openSse(BEARER);
  assert.equal(sse.res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  await sse.waitFor('event: snapshot');

  await fetch(`${appUrl}/orders/77`);
  await sse.waitFor('"route":"/orders/:id"');
  const lastId = Number(/id: (\d+)\nevent: request/.exec(sse.text)[1]);
  sse.close();

  // While disconnected, more traffic happens…
  await fetch(`${appUrl}/missed/1`);
  await sleep(20);

  // …the reconnecting client gets exactly what it missed, no full snapshot.
  const again = await openSse({ ...BEARER, 'last-event-id': String(lastId) });
  await again.waitFor('"route":"/missed/:id"');
  assert.ok(!again.text.includes('event: snapshot'));
  assert.ok(!again.text.includes('"route":"/orders/:id"'));
  again.close();
});

test('auditor flags missing Helmet headers and X-Powered-By', async () => {
  await fetch(`${appUrl}/ok`);
  await sleep(20);
  const { security, events } = getCollector().snapshot();
  const byId = Object.fromEntries(security.checks.map((c) => [c.id, c]));
  assert.equal(byId['security-headers'].status, 'fail');
  assert.equal(byId['x-powered-by'].status, 'warn');
  const kinds = events.filter((e) => e.type === 'alert').map((e) => e.kind);
  assert.ok(kinds.includes('missing-security-headers'));
  assert.ok(kinds.includes('x-powered-by'));
  const helmet = events.find((e) => e.kind === 'missing-security-headers');
  assert.match(helmet.fix, /app\.use\(helmet\(\)\)/);
});

test('auditor: login without rate limit + 401 burst from one IP', async () => {
  for (let i = 0; i < 12; i++) await fetch(`${appUrl}/login`, { method: 'POST' });
  await sleep(20);
  const { security, events } = getCollector().snapshot();
  const kinds = events.filter((e) => e.type === 'alert').map((e) => e.kind);
  assert.ok(kinds.includes('auth-no-rate-limit'));
  assert.ok(kinds.includes('auth-failure-burst'));
  assert.equal(security.authFailures[0].ip, '127.0.0.1');
  assert.ok(security.authFailures[0].count >= 12);
  assert.equal(security.checks.find((c) => c.id === 'rate-limit').status, 'fail');
});

test('auditor: CORS reflecting any origin with credentials, and failing preflights', async () => {
  for (const origin of ['https://a.example', 'https://b.example', 'https://evil.example']) {
    await fetch(`${appUrl}/reflect`, { headers: { origin } });
  }
  await fetch(`${appUrl}/items`, {
    method: 'OPTIONS',
    headers: { origin: 'http://localhost:4200', 'access-control-request-method': 'POST' },
  });
  await sleep(20);
  const { security, events } = getCollector().snapshot();
  const alerts = events.filter((e) => e.type === 'alert');
  assert.ok(alerts.some((a) => a.kind === 'cors-reflects-origin' && a.severity === 'critical'));
  assert.ok(alerts.some((a) => a.kind === 'cors-preflight-failing' && a.fix.includes('http://localhost:4200')));
  assert.equal(security.checks.find((c) => c.id === 'cors').status, 'fail');
});

test('IP rules: loopback forms, exact IPs and IPv4 CIDR', () => {
  assert.equal(normalizeIp('::ffff:127.0.0.1'), '127.0.0.1');
  assert.ok(ipMatches('::1', '127.0.0.1'), 'any loopback matches any loopback');
  assert.ok(ipMatches('192.168.1.77', '192.168.1.0/24'));
  assert.ok(!ipMatches('192.168.2.1', '192.168.1.0/24'));
  assert.ok(ipMatches('::ffff:10.1.2.3', '10.0.0.0/8'));
  assert.ok(!ipMatches('10.0.0.1', '10.0.0.0/99'), 'bad prefix never matches');
  assert.ok(!isIpAllowed('8.8.8.8', ['127.0.0.1', '::1']));
  assert.ok(allowsRemote(['127.0.0.1', '10.0.0.0/8']));
  assert.ok(!allowsRemote(['127.0.0.1', '::1']));
});

test('Host header guard against DNS rebinding', () => {
  for (const ok of ['localhost:4321', '127.0.0.1:4321', '[::1]:4321', 'app.localhost']) assert.ok(isLocalHostHeader(ok), ok);
  for (const bad of ['evil.example:4321', '192.168.1.5:4321', undefined]) assert.ok(!isLocalHostHeader(bad), String(bad));
});

test('static paths cannot escape the UI folder', () => {
  const root = resolve(tmpdir());
  assert.equal(safeJoin(root, '/index.html'), join(root, 'index.html'));
  // Either rejected (null) or clamped to a path that is still inside root — never outside.
  for (const evil of ['/../package.json', '/%2e%2e/%2e%2e/etc/passwd', '/..%5c..%5cwindows', '/..%2f..%2fsecret']) {
    const out = safeJoin(root, evil);
    assert.ok(out === null || out.startsWith(root + sep), `${evil} → ${out}`);
  }
  assert.equal(safeJoin(root, '/a%00.js'), null, 'null byte');
  assert.equal(safeJoin(root, '/%E0%A4%A'), null, 'malformed encoding');
});

test('wrong tokens are rate-limited (10 per minute per IP)', async () => {
  for (let i = 0; i < 10; i++) await fetch(`${dash}/api/health`, { headers: { authorization: 'Bearer wrong-wrong-wrong-wrong' } });
  const blocked = await fetch(`${dash}/api/health`, { headers: BEARER });
  assert.equal(blocked.status, 429, 'even the right token waits after 10 failures');
});
