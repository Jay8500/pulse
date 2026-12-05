// Node Pulse demo — an Express app with problems on purpose.
//   npm run demo            → insecure mode (no Helmet, X-Powered-By, no rate limits)
//   npm run demo:secure     → same app with headers + rate limit, to see checks turn green
import express from 'express';
import { nodePulse, trackQuery, getCorrelationId, dashboardReady } from '@spreadapps/node-pulse';

const PORT = Number(process.env.PORT ?? 3000);
const SECURE = process.argv.includes('--secure') || process.env.SECURE === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, min, max, dflt) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : dflt));

const app = express();
app.use(nodePulse({ dbSlowThresholdMs: 100, slowRequestMs: 250 })); // first middleware

// ── secure mode: what the advisor tells you to add ──────────────────────────
function rateLimit({ windowMs, limit }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    let h = hits.get(req.ip);
    if (!h || now - h.start > windowMs) h = { count: 0, start: now };
    h.count++;
    hits.set(req.ip, h);
    const remaining = Math.max(0, limit - h.count);
    const reset = Math.ceil((h.start + windowMs - now) / 1000);
    res.setHeader('RateLimit-Policy', `${limit};w=${windowMs / 1000}`);
    res.setHeader('RateLimit', `limit=${limit}, remaining=${remaining}, reset=${reset}`);
    if (h.count > limit) {
      res.setHeader('Retry-After', String(reset));
      return res.status(429).json({ error: 'Too many requests, slow down.' });
    }
    next();
  };
}

if (SECURE) {
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
    next();
  });
}
app.use(express.json({ limit: '10kb' }));

// ── fake database: timed with trackQuery, no real DB needed ─────────────────
const db = (sql, ms) => trackQuery(sql.split(' ').slice(0, 4).join(' '), () => sleep(ms), { sql });

// ── home ────────────────────────────────────────────────────────────────────
const LINKS = [
  ['/api/fast', 'Fast JSON — healthy baseline'],
  ['/api/users/42', 'Two quick queries'],
  ['/api/block?ms=400', 'Blocks the event loop for 400 ms (sync CPU loop)'],
  ['/api/slow-sql?ms=450', 'One slow SQL query (450 ms)'],
  ['/api/n-plus-one', 'N+1: 11 queries one after another → "slow, waiting on DB"'],
  ['/api/parallel', '3 queries in parallel → DB time ≈ the slowest one, not the sum'],
  ['/api/leak?mb=20', 'Leak 20 MB into a global array (heap chart jumps)'],
  ['/api/leak/auto', 'Leak 1 MB every 5 s for 6 min → memory-growth alert after ~5 min'],
  ['/api/leak/clear', 'Free the leaked memory'],
  ['/api/simulate/auth-burst', '25 failed logins from one IP → brute-force alert'],
  ['/api/simulate/rate-burst', '30 calls to a rate-limited route → 429 burst'],
  ['/api/simulate/cors', 'CORS echoing any origin + a failing preflight'],
  ['/api/error', 'Throws → 500'],
];

app.get('/', (req, res) => {
  const items = LINKS.map(([href, text]) => `<li><a href="${href}">${href}</a> — ${text}</li>`).join('');
  res.type('html').send(`<!doctype html><meta charset="utf-8"><title>Node Pulse demo</title>
<body style="font:15px/1.6 system-ui;max-width:820px;margin:32px auto;padding:0 16px">
<h1>Node Pulse demo ${SECURE ? '(secure mode)' : '(insecure on purpose)'}</h1>
<p>Open the dashboard at <a href="http://localhost:4321/dashboard">http://localhost:4321/dashboard</a>, then click around.
Open DevTools → Network → a request → <b>Timing</b> to see the Server-Timing split.</p><ul>${items}</ul></body>`);
});

// ── healthy ─────────────────────────────────────────────────────────────────
app.get('/api/fast', (req, res) => res.json({ ok: true, requestId: getCorrelationId() }));

app.get('/api/users/:id', async (req, res) => {
  const [user] = await Promise.all([db('SELECT id, name FROM users WHERE id = $1', 12)]);
  await db('SELECT count(*) FROM orders WHERE user_id = $1', 15);
  res.json({ id: Number(req.params.id), name: 'Demo user', user: !!user });
});

// ── event loop ──────────────────────────────────────────────────────────────
app.get('/api/block', (req, res) => {
  const ms = clamp(req.query.ms, 1, 5000, 400);
  const until = Date.now() + ms;
  let n = 0;
  while (Date.now() < until) n++; // synchronous: nothing else can run meanwhile
  res.json({ blockedMs: ms, loops: n });
});

// ── database ────────────────────────────────────────────────────────────────
app.get('/api/slow-sql', async (req, res) => {
  const ms = clamp(req.query.ms, 1, 10000, 450);
  await db("SELECT * FROM orders WHERE customer_email = 'someone@example.com' ORDER BY created_at DESC", ms);
  res.json({ queryMs: ms });
});

app.get('/api/n-plus-one', async (req, res) => {
  await db('SELECT id FROM orders WHERE user_id = 42 LIMIT 10', 20);
  for (let i = 1; i <= 10; i++) await db(`SELECT * FROM order_items WHERE order_id = ${i}`, 25);
  res.json({ queries: 11 });
});

app.get('/api/parallel', async (req, res) => {
  await Promise.all([
    db('SELECT * FROM products WHERE featured = true', 80),
    db('SELECT * FROM banners WHERE active = true', 60),
    db('SELECT * FROM categories', 40),
  ]);
  res.json({ queries: 3 });
});

// ── memory ──────────────────────────────────────────────────────────────────
const leaked = [];
let autoLeak;
const leakMb = (mb) => {
  for (let i = 0; i < mb; i++) leaked.push(`${Date.now()}-${Math.random()}-`.padEnd(1_048_576, 'x'));
};

app.get('/api/leak', (req, res) => {
  leakMb(clamp(req.query.mb, 1, 200, 20));
  res.json({ leakedMb: leaked.length });
});

app.get('/api/leak/auto', (req, res) => {
  if (!autoLeak) {
    const stopAt = Date.now() + 6 * 60_000;
    autoLeak = setInterval(() => {
      if (Date.now() > stopAt) return void (clearInterval(autoLeak), (autoLeak = undefined));
      leakMb(1);
    }, 5000);
  }
  res.json({ leaking: '1 MB every 5 s for 6 minutes (12 MB/min)', leakedMb: leaked.length });
});

app.get('/api/leak/clear', (req, res) => {
  leaked.length = 0;
  if (autoLeak) clearInterval(autoLeak);
  autoLeak = undefined;
  res.json({ leakedMb: 0 });
});

// ── security & traffic ──────────────────────────────────────────────────────
const loginLimiter = SECURE ? rateLimit({ windowMs: 15 * 60_000, limit: 10 }) : (req, res, next) => next();

app.post('/api/login', loginLimiter, (req, res) => {
  const { email, password } = req.body ?? {};
  if (email === 'demo@example.com' && password === 'demo') return res.json({ token: 'demo-token' });
  res.status(401).json({ error: 'Wrong email or password' });
});

app.get('/api/limited', rateLimit({ windowMs: 60_000, limit: 5 }), (req, res) => res.json({ ok: true }));

app.get('/api/cors-bad', (req, res) => {
  // The classic mistake: cors({ origin: true, credentials: true })
  if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.json({ secret: 'user data' });
});

// Simulations call this same server, so the traffic flows through the middleware like real clients.
const self = (path, init) => fetch(`http://127.0.0.1:${PORT}${path}`, init).then((r) => r.status);

app.get('/api/simulate/auth-burst', async (req, res) => {
  const n = clamp(req.query.n, 1, 100, 25);
  const statuses = [];
  for (let i = 0; i < n; i++) {
    statuses.push(await self('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'python-requests/2.32' },
      body: JSON.stringify({ email: 'admin@example.com', password: `guess${i}` }),
    }));
  }
  res.json({ attempts: n, statuses });
});

app.get('/api/simulate/rate-burst', async (req, res) => {
  const n = clamp(req.query.n, 1, 100, 30);
  const statuses = [];
  for (let i = 0; i < n; i++) statuses.push(await self('/api/limited'));
  res.json({ calls: n, statuses });
});

app.get('/api/simulate/cors', async (req, res) => {
  for (const origin of ['https://shop.example', 'https://partner.example', 'https://evil.example']) {
    await self('/api/cors-bad', { headers: { origin } });
  }
  const preflight = await self('/api/fast', {
    method: 'OPTIONS',
    headers: { origin: 'http://localhost:4200', 'access-control-request-method': 'POST' },
  });
  res.json({ reflected: 3, preflightStatus: preflight });
});

app.get('/api/error', () => {
  throw new Error('Something broke on purpose');
});

app.use((err, req, res, _next) => {
  res.status(500).json({ error: 'Internal error', requestId: getCorrelationId() });
});

app.listen(PORT, '127.0.0.1', async () => {
  console.log(`demo app   → http://localhost:${PORT}  ${SECURE ? '(secure mode)' : '(insecure on purpose)'}`);
  const dash = await dashboardReady();
  if (dash) console.log(`dashboard  → ${dash.url}`);
  console.log('traffic    → npm run traffic   (in another terminal)');
});
