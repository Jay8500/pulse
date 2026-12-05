import type { Advice } from './advisor.js';

/** Plain-English cause + copy-paste fix for every security / traffic finding. */

export function missingHeadersAdvice(missing: string[], route: string): Advice {
  return {
    kind: 'missing-security-headers',
    severity: 'warn',
    title: 'Security headers missing (no Helmet)',
    cause:
      `Responses (e.g. ${route}) are sent without ${missing.join(', ')}. Without them browsers will guess content ` +
      'types (MIME sniffing), let other sites frame your pages (clickjacking) and allow plain-HTTP downgrades. ' +
      'Helmet sets all of these with one line.',
    fix: `// npm install helmet
const helmet = require('helmet');
app.use(helmet()); // add before your routes

// Pure API (no HTML)? A lighter, dependency-free version:
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
});`,
  };
}

export function poweredByAdvice(value: string): Advice {
  return {
    kind: 'x-powered-by',
    severity: 'info',
    title: `Server announces itself: "X-Powered-By: ${value}"`,
    cause:
      'Every response tells the world which framework you run. It does not make you vulnerable by itself, ' +
      'but it lets automated scanners pick exploits for your exact stack. Turning it off costs nothing.',
    fix: `app.disable('x-powered-by');   // Express
// or: app.use(helmet())       // Helmet removes it too`,
  };
}

export function corsWildcardAdvice(route: string): Advice {
  return {
    kind: 'cors-wildcard',
    severity: 'info',
    title: 'CORS allows every website (Access-Control-Allow-Origin: *)',
    cause:
      `${route} answers any origin. That is fine for a truly public, read-only API. If this API serves ` +
      'user data, any website your users visit can call it from their browser. List the frontends you trust instead.',
    fix: `// npm install cors
const cors = require('cors');
const allowed = ['https://app.example.com', 'http://localhost:4200'];
app.use(cors({
  origin(origin, cb) {
    // no Origin = Postman, curl, mobile apps, server-to-server
    if (!origin || allowed.includes(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
}));`,
  };
}

export function corsReflectAdvice(origins: string[]): Advice {
  return {
    kind: 'cors-reflects-origin',
    severity: 'critical',
    title: 'CORS echoes any Origin back WITH credentials',
    cause:
      `The API copied ${origins.length} different Origin values (${origins.slice(0, 3).join(', ')}…) into ` +
      'Access-Control-Allow-Origin and also sent Access-Control-Allow-Credentials: true. Any website can now make ' +
      "logged-in requests as your user and read the answers (cookies are sent). This usually comes from cors({ origin: true, credentials: true }).",
    fix: `// Replace origin: true with an explicit allow-list
const allowed = new Set(['https://app.example.com', 'http://localhost:4200']);
app.use(cors({
  credentials: true,
  origin(origin, cb) {
    if (!origin || allowed.has(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
}));`,
  };
}

export function corsPreflightAdvice(origin: string, route: string, status: number): Advice {
  return {
    kind: 'cors-preflight-failing',
    severity: 'warn',
    title: `CORS preflight failing for ${origin}`,
    cause:
      `The browser at ${origin} sent an OPTIONS preflight to ${route} and got ${status} without ` +
      'Access-Control-Allow-Origin. The browser blocks the real request, so your Angular/React app sees a ' +
      '"CORS error" even though Postman works (Postman never sends preflights).',
    fix: `// npm install cors — register it BEFORE routes and auth middleware
const cors = require('cors');
app.use(cors({
  origin: ['${origin}'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
// Auth middleware must let OPTIONS through:
app.use((req, res, next) => (req.method === 'OPTIONS' ? next() : requireAuth(req, res, next)));`,
  };
}

export function authNoRateLimitAdvice(route: string, count: number): Advice {
  return {
    kind: 'auth-no-rate-limit',
    severity: 'warn',
    title: `No rate limit on ${route}`,
    cause:
      `${count} responses from this login/token endpoint carried no RateLimit or Retry-After headers, so ` +
      'nothing stops a script from trying thousands of passwords or OTPs per minute.',
    fix: `// npm install express-rate-limit
const { rateLimit } = require('express-rate-limit');
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,                // 10 attempts per IP per window
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
app.post('/login', authLimiter, loginHandler);
// Behind a proxy (nginx, load balancer): app.set('trust proxy', 1) so the real client IP is used.`,
  };
}

export function authBurstAdvice(ip: string, count: number): Advice {
  return {
    kind: 'auth-failure-burst',
    severity: count >= 50 ? 'critical' : 'warn',
    title: `${count} failed logins from ${ip} in 1 minute`,
    cause:
      `One client got ${count} 401/403 responses within a minute. That is password guessing or credential ` +
      'stuffing, or a frontend stuck retrying with an expired token.',
    fix: `// 1) Rate-limit failed attempts per IP + account (express-rate-limit)
const { rateLimit } = require('express-rate-limit');
app.use('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true }));

// 2) Frontend stuck in a loop? Stop retrying on 401 (Angular interceptor):
// catchError(err => { if (err.status === 401) { this.auth.logout(); return EMPTY; } return throwError(() => err); })`,
  };
}

export function rateLimitBurstAdvice(count: number): Advice {
  return {
    kind: 'rate-limit-burst',
    severity: 'info',
    title: `${count} requests rate-limited (429) in 1 minute`,
    cause:
      'Your rate limiter is rejecting a lot of traffic. Either it is stopping an attack (good) or the limit is too ' +
      'tight for real users — e.g. many users behind one office/mobile NAT IP share one counter.',
    fix: `// Key logged-in users by user id instead of IP, keep IP limits for anonymous traffic
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  limit: (req) => (req.user ? 300 : 60),
  keyGenerator: (req) => (req.user ? 'user:' + req.user.id : ipKeyGenerator(req.ip)),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}));`,
  };
}
