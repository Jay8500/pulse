import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  nodePulse,
  trackQuery,
  trackPg,
  getCorrelationId,
  getCollector,
  RingBuffer,
  normalizePath,
  sanitizeSql,
} from '@spreadapps/node-pulse';

// Long interval: tests call sampleNow() themselves.
const pulse = nodePulse({ sampleIntervalMs: 60_000, slowRequestMs: 10_000, port: false, audit: false });
const collector = getCollector();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve(handler) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => pulse(req, res, () => handler(req, res)));
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function call(handler, path = '/', headers = {}) {
  const server = await serve(handler);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers });
    const body = await res.text();
    await sleep(20); // let 'finish' run on the server side
    return { res, body };
  } finally {
    server.close();
  }
}

const lastRequest = () => collector.events.toArray().findLast((e) => e.type === 'request');
const timing = (header, name) => Number(new RegExp(`${name};dur=([\\d.]+)`).exec(header)?.[1]);

test('package has zero runtime dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
});

test('Server-Timing splits Node vs DB time and correlation id follows the request', async () => {
  const { res, body } = await call(async (req, res) => {
    await trackQuery('sleep', () => sleep(40), { sql: "SELECT * FROM users WHERE email = 'a@b.c'" });
    res.end(getCorrelationId());
  }, '/users/42?token=secret');

  const st = res.headers.get('server-timing');
  assert.ok(st, 'Server-Timing header present');
  assert.ok(timing(st, 'db') >= 35, `db time ${st}`);
  assert.ok(timing(st, 'total') >= timing(st, 'db'));
  assert.equal(res.headers.get('x-request-id'), body, 'id visible inside the handler via ALS');

  const ev = lastRequest();
  assert.equal(ev.path, '/users/42', 'query string stripped');
  assert.equal(ev.route, '/users/:id');
  assert.equal(ev.dbCount, 1);
});

test('parallel queries are not double-counted', async () => {
  const { res } = await call(async (req, res) => {
    await Promise.all([trackQuery('a', () => sleep(50)), trackQuery('b', () => sleep(50))]);
    res.end('ok');
  });
  const db = timing(res.headers.get('server-timing'), 'db');
  assert.ok(db >= 45 && db < 90, `union wall time, got ${db}`);
  assert.equal(lastRequest().dbCount, 2);
});

test('incoming correlation id is reused, unsafe ones are replaced', async () => {
  const ok = await call((req, res) => res.end(), '/', { 'x-request-id': 'abc-12345678' });
  assert.equal(ok.res.headers.get('x-request-id'), 'abc-12345678');
  const bad = await call((req, res) => res.end(), '/', { 'x-request-id': '<script>alert(1)</script>' });
  assert.notEqual(bad.res.headers.get('x-request-id'), '<script>alert(1)</script>');
});

test('client classification from User-Agent and Origin', async () => {
  await call((req, res) => res.end(), '/', { 'user-agent': 'PostmanRuntime/7.39.0' });
  assert.deepEqual(lastRequest().client, { kind: 'api-tool', name: 'Postman' });

  await call((req, res) => res.end(), '/', {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
    origin: 'http://localhost:4200',
  });
  const c = lastRequest().client;
  assert.equal(c.kind, 'browser');
  assert.equal(c.name, 'Chrome');
  assert.equal(c.framework, 'Angular (ng serve)');
});

test('slow query is logged with literals stripped and raises an alert with a fix', async () => {
  await trackQuery('report', () => sleep(120), { sql: "SELECT * FROM orders WHERE phone = '9876543210' AND total > 500" });
  const q = collector.events.toArray().findLast((e) => e.type === 'query');
  assert.equal(q.slow, true);
  assert.equal(q.sql, 'SELECT * FROM orders WHERE phone = ? AND total > ?');
  const alert = collector.events.toArray().findLast((e) => e.type === 'alert' && e.kind === 'slow-query');
  assert.ok(alert.cause.length > 20 && alert.fix.includes('CREATE INDEX'));
});

test('trackPg times promise and callback queries', async () => {
  const fakeClient = {
    query(text, values, cb) {
      const callback = typeof values === 'function' ? values : cb;
      if (callback) return void setTimeout(() => callback(null, { rows: [] }), 5);
      return sleep(5).then(() => ({ rows: [] }));
    },
  };
  trackPg(fakeClient);
  trackPg(fakeClient); // idempotent
  const { res } = await call(async (req, res) => {
    await fakeClient.query('SELECT 1');
    await new Promise((r) => fakeClient.query('SELECT 2', [], r));
    res.end();
  });
  assert.ok(timing(res.headers.get('server-timing'), 'db') >= 8);
  assert.equal(lastRequest().dbCount, 2);
});

test('a block missed by the histogram is still caught by timer drift', () => {
  collector.sampleNow(); // fresh window: histogram has no samples yet
  const sample = collector.sampleNow(120); // the sampling timer fired 120 ms late
  assert.ok(sample.loop.lagMaxMs >= 120 && sample.loop.lagP99Ms >= 120);
});

test('event loop block is detected with a plain-English alert', async () => {
  collector.sampleNow(); // reset the window
  await sleep(40); // let the histogram tick once after the reset
  const until = Date.now() + 150;
  while (Date.now() < until) { /* block the loop on purpose */ }
  await sleep(30); // let the histogram timer record the late tick
  const sample = collector.sampleNow();
  assert.ok(sample.loop.lagMaxMs >= 100, `lag max ${sample.loop.lagMaxMs}`);
  assert.ok(sample.memory.heapUsedMb > 0);
  const alert = collector.events.toArray().findLast((e) => e.type === 'alert' && e.kind === 'event-loop-lag');
  assert.ok(alert && alert.fix.includes('worker_threads'));
});

test('ESM and CJS copies share one collector', () => {
  const require = createRequire(import.meta.url);
  const cjs = require('@spreadapps/node-pulse');
  assert.equal(cjs.getCollector(), collector);
});

test('since(seq) returns only newer messages, in order', () => {
  const all = collector.since(0);
  const mid = all[Math.floor(all.length / 2)].seq;
  const newer = collector.since(mid);
  assert.ok(newer.every((m) => m.seq > mid));
  assert.ok(newer.every((m, i) => i === 0 || newer[i - 1].seq < m.seq));
});

test('ring buffer keeps only the newest N items', () => {
  const rb = new RingBuffer(3);
  for (let i = 1; i <= 5; i++) rb.push(i);
  assert.deepEqual(rb.toArray(), [3, 4, 5]);
  assert.equal(rb.last(), 5);
  assert.throws(() => new RingBuffer(0), RangeError);
});

test('helpers: path normalisation and SQL sanitising', () => {
  assert.equal(normalizePath('/orders/123/items/9f1c2b3a-1d2e-4f5a-8b9c-0d1e2f3a4b5c'), '/orders/:id/items/:uuid');
  assert.equal(sanitizeSql('select * from t where id = $1 and n = 5'), 'select * from t where id = $1 and n = ?');
});
