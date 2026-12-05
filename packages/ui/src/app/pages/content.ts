/** All copy for pulse.spreadapps.in. Rule: short sentences, simple words, one idea per line. */

export const STEPS = [
  { icon: 'package', title: 'Install', text: 'Add it to your Node.js project.', code: 'npm install spreadpulse', file: 'terminal' },
  { icon: 'plug', title: 'Add one line', text: 'Put it before your routes.', code: 'app.use(spreadPulse());', file: 'server.js' },
  { icon: 'monitor', title: 'Open the dashboard', text: 'Run your app and open this link.', code: 'http://localhost:4321/dashboard', file: 'browser' },
];

/** Steps once `npx spreadpulse init` is on npm (v0.2.0+) — shown when SITE.cliReady is true. */
export const STEPS_CLI = [
  { icon: 'terminal', title: 'Run one command', text: 'In your project folder (where package.json is).', code: 'npx spreadpulse init', file: 'terminal' },
  {
    icon: 'check',
    title: 'Answer 2 questions',
    text: 'Pick your server file and press Y. It installs the package and adds the code.',
    code: 'Which file creates your server?\n  1) src/server.js  (Express)\nChoose [1]: 1\nGo ahead? (Y/n) y\n✔ Done!',
    file: 'terminal',
  },
  { icon: 'monitor', title: 'Open the dashboard', text: 'Start your app and open this link.', code: 'http://localhost:4321/dashboard', file: 'browser' },
];

export const FEATURES = [
  { icon: 'database', title: 'Code or database?', text: 'Every request shows Node.js time and database time side by side.' },
  { icon: 'zap', title: 'Server freezing?', text: 'Finds the code that blocks Node.js and tells you which route.' },
  { icon: 'memory', title: 'Memory leak?', text: 'Warns you when memory keeps going up and never comes down.' },
  { icon: 'timer', title: 'Which API is slow?', text: 'Lists your slowest routes and database queries.' },
  { icon: 'shield-check', title: 'Is it secure?', text: 'Checks security headers, CORS, rate limits and login attacks.' },
  { icon: 'users', title: 'Who is calling?', text: 'Shows traffic from your web app, mobile apps and Postman.' },
];

export const EXAMPLE_ALERT = {
  title: 'GET /api/orders is slow — 94% of the time is the database',
  cause: 'Your 2 queries run one after the other. Run them together and add an index.',
  fix: `// Run both queries at the same time
const [user, orders] = await Promise.all([
  db.query('SELECT * FROM users WHERE id = $1', [id]),
  db.query('SELECT * FROM orders WHERE user_id = $1', [id]),
]);

// Add an index (PostgreSQL)
// CREATE INDEX idx_orders_user_id ON orders (user_id);`,
};

export const CODE = [
  {
    id: 'express',
    label: 'Express',
    file: 'server.js',
    code: `const express = require('express');
const { spreadPulse } = require('spreadpulse');

const app = express();
app.use(spreadPulse());   // add this first

app.listen(3000);
// Dashboard: http://localhost:4321/dashboard`,
  },
  {
    id: 'pg',
    label: 'PostgreSQL',
    file: 'db.js',
    code: `const { Pool } = require('pg');
const { trackPg } = require('spreadpulse');

// Every query is now timed
const pool = trackPg(new Pool());`,
  },
  {
    id: 'any-db',
    label: 'Any database',
    file: 'users.js',
    code: `const { trackQuery } = require('spreadpulse');

// Wrap any database call: Prisma, MongoDB, MySQL, Redis...
const users = await trackQuery('get users', () =>
  prisma.user.findMany(),
);`,
  },
  {
    id: 'nest',
    label: 'NestJS',
    file: 'main.ts',
    code: `import { spreadPulse } from 'spreadpulse';

const app = await NestFactory.create(AppModule);
app.use(spreadPulse());
await app.listen(3000);`,
  },
];

export const PRIVACY = [
  { icon: 'server', title: 'Runs on your server', text: 'No cloud. No account. Works offline.' },
  { icon: 'lock', title: 'Only you can see it', text: 'The dashboard opens only on your own machine.' },
  { icon: 'fingerprint', title: 'No personal data', text: 'Emails, phone numbers and passwords are never saved.' },
  { icon: 'gauge', title: 'Very light', text: 'Adds about 0.01 ms to each request.' },
];

export const FAQ = [
  { q: 'Will it slow down my app?', a: 'No. It adds about 0.01 ms per request and uses a small, fixed amount of memory.' },
  { q: 'Does it send my data anywhere?', a: 'No. Everything stays on your server. It makes no network calls.' },
  {
    q: 'What does it work with?',
    a: 'Node.js 18 or newer with Express, NestJS or plain node:http. Any database (PostgreSQL has a one-line helper). Any frontend — Angular, React, mobile apps or Postman.',
  },
  {
    q: 'Can I use it in production?',
    a: 'Yes. The dashboard opens only on the server itself. To open it from another computer, set a password: spreadPulse({ secret: "your-long-secret" }).',
  },
  {
    q: 'I run two Node.js servers on one machine. Does one block the other?',
    a: 'No. Each server is its own process with its own event loop. Give the second one its own dashboard port: spreadPulse({ port: 4322 }).',
  },
  { q: 'Can I change the limits?', a: 'Yes. Example: spreadPulse({ slowRequestMs: 300 }). All options are listed on the npm page.' },
  { q: 'Is it free?', a: 'Yes. Free and open source (MIT licence).' },
];
