// Proves `require()` works for CommonJS apps (Express 4 projects, older codebases).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pulse = require('@spreadapps/node-pulse');

test('CJS build exposes the full API', () => {
  for (const name of ['nodePulse', 'withPulse', 'trackQuery', 'trackPg', 'getCorrelationId', 'getCollector', 'RingBuffer']) {
    assert.equal(typeof pulse[name], 'function', name);
  }
});

test('withPulse works with a plain node:http server', async () => {
  const server = http.createServer(
    pulse.withPulse((req, res) => res.end(pulse.getCorrelationId()), { sampleIntervalMs: 60000, port: false }),
  );
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/`);
    const body = await res.text();
    assert.match(res.headers.get('server-timing'), /node;dur=[\d.]+.*db;dur=0\.0/);
    assert.equal(res.headers.get('x-request-id'), body);
  } finally {
    server.close();
  }
});

test('invalid options fail fast with a clear message', () => {
  assert.throws(() => pulse.nodePulse({ port: 70000 }), /port/);
  assert.throws(() => pulse.nodePulse({ secret: 'short' }), /secret/);
  assert.throws(() => pulse.nodePulse({ allowIps: ['10.0.0.0/8'] }), /secret is required|"secret" is required/);
});
