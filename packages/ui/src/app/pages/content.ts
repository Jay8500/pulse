/** All copy for the docs portal. Plain words first, technical words second. */

export const STEPS = [
  {
    icon: 'package',
    title: 'Install the package',
    text: 'One small npm package. It has zero dependencies, so it adds nothing else to your project.',
    code: 'npm install @spreadapps/node-pulse',
    file: 'terminal',
  },
  {
    icon: 'plug',
    title: 'Add one line to your app',
    text: 'Put it before your routes. That is all the setup there is.',
    code: "const { nodePulse } = require('@spreadapps/node-pulse');\n\napp.use(nodePulse());",
    file: 'server.js',
  },
  {
    icon: 'monitor',
    title: 'Open the dashboard',
    text: 'Start your app as usual, then open this address in your browser. It only works on your own machine.',
    code: 'http://localhost:4321/dashboard',
    file: 'browser',
  },
];

export const FEATURES = [
  {
    icon: 'database',
    title: 'Is it my code or my database?',
    text: 'Every response is split into "time in Node.js" and "time waiting for the database". You instantly know which one to fix.',
    tag: 'TTFB split',
  },
  {
    icon: 'zap',
    title: 'Something is freezing the server',
    text: 'Node.js runs your code on one thread. A heavy loop or a sync file read makes every other user wait. Node Pulse catches it and names the route.',
    tag: 'Event loop',
  },
  {
    icon: 'memory',
    title: 'Memory keeps going up',
    text: 'A leak slowly eats memory until the app crashes at 3 a.m. Node Pulse spots a steady climb long before that.',
    tag: 'Memory leaks',
  },
  {
    icon: 'timer',
    title: 'Which endpoint is slow?',
    text: 'Routes are grouped like /users/:id, with average, p95 and slowest times. Slow SQL is listed with private values removed.',
    tag: 'Slow routes & queries',
  },
  {
    icon: 'shield-check',
    title: 'Is my API safe?',
    text: 'Checks for missing security headers, risky CORS, login pages without a rate limit and password-guessing attacks.',
    tag: 'Security audit',
  },
  {
    icon: 'users',
    title: 'Who is calling my API?',
    text: 'See how much traffic comes from your Angular or React app, Android and Flutter apps, Postman or other servers.',
    tag: 'Traffic',
  },
];

export const EXAMPLE_ALERT = {
  title: 'GET /api/orders slow: 640 ms, 94% waiting on the database',
  cause:
    'Of 640 ms before the first byte, 602 ms was spent waiting on 2 database queries and only 38 ms in Node.js. Node is not the bottleneck — the queries are. Usual reasons: queries running one after another that could run together, a missing index, or an N+1 loop.',
  fix: `// Independent queries: run them in parallel, not one after another
const [user, orders] = await Promise.all([
  db.query('SELECT * FROM users WHERE id = $1', [id]),
  db.query('SELECT * FROM orders WHERE user_id = $1 LIMIT 50', [id]),
]);

// Index the column you filter on (PostgreSQL, no table lock):
// CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_user_id ON orders (user_id);`,
};

export const CODE = [
  {
    id: 'express-cjs',
    label: 'Express (require)',
    file: 'server.js',
    code: `const express = require('express');
const { nodePulse } = require('@spreadapps/node-pulse');

const app = express();
app.use(nodePulse());          // first, before your routes

app.get('/api/products', async (req, res) => {
  res.json(await getProducts());
});

app.listen(3000);
// Dashboard: http://localhost:4321/dashboard`,
  },
  {
    id: 'express-esm',
    label: 'Express (import / TS)',
    file: 'server.ts',
    code: `import express from 'express';
import { nodePulse } from '@spreadapps/node-pulse';

const app = express();
app.use(nodePulse({ slowRequestMs: 300 }));

app.listen(3000);`,
  },
  {
    id: 'nest',
    label: 'NestJS',
    file: 'main.ts',
    code: `import { NestFactory } from '@nestjs/core';
import { nodePulse } from '@spreadapps/node-pulse';
import { AppModule } from './app.module';

const app = await NestFactory.create(AppModule); // Express adapter (the default)
app.use(nodePulse());
await app.listen(3000);`,
  },
  {
    id: 'pg',
    label: 'PostgreSQL (pg)',
    file: 'db.js',
    code: `const { Pool } = require('pg');
const { trackPg } = require('@spreadapps/node-pulse');

// One line: every query from this pool is timed.
const pool = trackPg(new Pool({ connectionString: process.env.DATABASE_URL }));

module.exports = pool;`,
  },
  {
    id: 'any-db',
    label: 'Prisma / Mongo / any DB',
    file: 'users.service.js',
    code: `const { trackQuery } = require('@spreadapps/node-pulse');

// Wrap any async call: Prisma, Mongoose, Knex, Redis, another API...
const users = await trackQuery('users.list', () =>
  prisma.user.findMany({ take: 50 }),
);`,
  },
  {
    id: 'plain-http',
    label: 'Plain node:http',
    file: 'server.js',
    code: `const http = require('node:http');
const { withPulse } = require('@spreadapps/node-pulse');

http.createServer(withPulse((req, res) => {
  res.end('hello');
})).listen(3000);`,
  },
  {
    id: 'logs',
    label: 'Request id in logs',
    file: 'logger.js',
    code: `const { getCorrelationId } = require('@spreadapps/node-pulse');

// Same id as the x-request-id response header — follow one request end to end.
function log(message) {
  console.log(JSON.stringify({ requestId: getCorrelationId(), message }));
}`,
  },
];

export const COMPAT = [
  { title: 'Node.js', items: ['18', '20', '22', '24'], note: 'Works with both require() and import.' },
  { title: 'Servers', items: ['Express 4 & 5', 'NestJS (Express)', 'Connect', 'node:http'], note: 'Fastify / Koa: coming later.' },
  { title: 'Databases', items: ['PostgreSQL (pg)', 'Prisma', 'MongoDB', 'MySQL', 'Redis', 'Any async call'], note: 'pg has a 1-line hook, the rest use trackQuery().' },
  { title: 'Frontends & clients', items: ['Angular', 'React', 'Vue', 'Android', 'iOS', 'Flutter', 'Postman', 'curl'], note: 'Nothing to install on the frontend.' },
];

export const PRIVACY = [
  { icon: 'server', title: 'Runs on your server', text: 'No cloud, no account, no sign-up. Works on air-gapped and government servers.' },
  { icon: 'lock', title: 'Private by default', text: 'The dashboard only answers on 127.0.0.1. Remote access needs a secret token you choose.' },
  { icon: 'fingerprint', title: 'No personal data kept', text: 'Query strings are dropped. Emails, phone numbers and ids inside SQL become "?". Bodies are never read.' },
  { icon: 'gauge', title: 'Tiny overhead', text: 'About 0.01 ms per request in our benchmark (the limit we set is 1 ms). Memory is capped — old data is overwritten.' },
];

export const OPTIONS = [
  ['port', '4321', 'Dashboard port. false = no dashboard, 0 = random port.'],
  ['dbSlowThresholdMs', '100', 'A query slower than this is flagged.'],
  ['slowRequestMs', '500', 'A response slower than this (to the first byte) raises an alert.'],
  ['eventLoopLagMs', '50', 'Event loop delay above this raises an alert.'],
  ['memoryGrowthMbPerMin', '2', 'Steady memory growth above this (over 5 minutes) raises a leak alert.'],
  ['secret', '–', 'Password for the dashboard (16+ characters). Needed for remote access.'],
  ['allowIps', 'this machine', "Who may open the dashboard, e.g. ['10.0.0.0/24']."],
  ['audit', 'true', 'Run the security checks.'],
  ['serverTiming', 'true', 'Add the Server-Timing header (visible in browser DevTools).'],
  ['enabled', 'true', 'false (or NODE_PULSE=off) switches everything off.'],
];

export const FAQ = [
  {
    q: 'Will it slow down my API?',
    a: 'No. In our benchmark it adds about 7 microseconds (0.007 ms) per request. Everything heavy happens after the response is sent, and memory use is fixed: old data is overwritten, never piled up.',
  },
  {
    q: 'Does it send my data anywhere?',
    a: 'Never. The package makes zero network calls. The dashboard is served by your own app on port 4321 and reads data straight from memory.',
  },
  {
    q: 'Can I use it in production?',
    a: 'Yes. Keep the default (dashboard on 127.0.0.1 only) and use an SSH tunnel, or set a secret and allowIps to open it from your office network. Nothing is exposed without a token.',
  },
  {
    q: 'What is "TTFB" and "Server-Timing"?',
    a: 'TTFB is Time To First Byte: how long your server took before it started answering. Node Pulse adds a Server-Timing header to each response, so Chrome DevTools → Network → Timing shows the Node vs database split for every request.',
  },
  {
    q: 'I use PM2 / cluster mode. Does it work?',
    a: 'Yes, metrics are collected in every worker. Only one worker can own port 4321, so the dashboard shows that worker; the others print one "port busy" line. A combined view is on the roadmap.',
  },
  {
    q: 'Is it free?',
    a: 'Yes. MIT licence, free for personal and commercial use.',
  },
];

export const SERVER_TIMING = `Server-Timing: node;dur=4.2;desc="Node.js", db;dur=38.1;desc="DB (2 queries)", total;dur=42.3
x-request-id: 3f6c1c3e-8b1a-4c2f-9e55-0b2d7a1c9f10`;

export const REMOTE = `app.use(nodePulse({
  secret: process.env.PULSE_SECRET,   // 16+ characters
  allowIps: ['10.0.0.0/24'],          // your office network
}));
// then open http://SERVER-IP:4321/dashboard?token=YOUR_SECRET`;
