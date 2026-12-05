# @spreadapps/node-pulse

Zero-dependency, offline-first performance pulse for Node.js APIs. By Spread Apps.
Runs 100% on your server — no cloud, no account, works air-gapped.

- **TTFB split** — W3C `Server-Timing` header shows Node.js time vs database time for every response (open DevTools → Network → Timing).
- **Event loop lag**, **memory growth / leak detection**, GC pauses, CPU.
- **Slow routes & slow queries** with SQL literals stripped.
- Every alert comes with a plain-English cause and a copy-paste fix.
- Node.js >= 18, ESM + CommonJS, Express / Connect / plain `http`.

## Quick setup (one command)

In your project's root folder (where `package.json` is):

```bash
npx @spreadapps/node-pulse init
```

It asks which file starts your server, shows the exact lines it will add, and only after you press **Y** it
installs the package and adds them (plus `trackPg` if it finds a PostgreSQL `Pool`). It never edits anything
without asking. Options: `--file <path>`, `--yes`, `--dry-run`, `--no-install`.

## Manual install

```bash
npm install @spreadapps/node-pulse
```

```js
const express = require('express');            // or: import express from 'express'
const { Pool } = require('pg');
const { nodePulse, trackPg, trackQuery, getCorrelationId } = require('@spreadapps/node-pulse');

const app = express();
app.use(nodePulse({ dbSlowThresholdMs: 100 })); // first, before your routes

const pool = trackPg(new Pool());               // 1 line: every pg query is timed

app.get('/users', async (req, res) => {
  // Any other DB / async call:
  const users = await trackQuery('users.list', () => prisma.user.findMany());
  console.log('request', getCorrelationId());   // same id as the x-request-id response header
  res.json(users);
});
```

Response header:

```
Server-Timing: node;dur=4.2;desc="Node.js", db;dur=38.1;desc="DB (2 queries)", total;dur=42.3
x-request-id: 3f6c1c3e-…
```

## Dashboard

When your app starts, the agent opens a local dashboard on **http://localhost:4321/dashboard**. It binds to `127.0.0.1` only, so nothing is exposed to the network.

- `GET /sse`: live stream of requests, slow queries, alerts and samples (Server-Sent Events). A tab that reconnects only receives what it missed.
- `GET /api/snapshot`: everything in one JSON call.

**Remote access** (e.g. viewing an office server from your laptop) requires a secret:

```js
app.use(nodePulse({ secret: process.env.PULSE_SECRET, allowIps: ['10.0.0.0/24'] }));
// open http://<server-ip>:4321/dashboard?token=<secret>  → signs in with an HttpOnly cookie
```

Other `port` values: `false` turns the dashboard off (metrics are still collected), `0` picks a random port. If the port is busy, for example with several workers, the agent logs one line and keeps running. It never crashes your app.

## Security audit

The agent passively reads the response headers and status codes your app already sends. It never sends traffic of its own and never reads request or response bodies. It flags:

- missing Helmet headers and `X-Powered-By`
- CORS that allows `*`, CORS that echoes any Origin while allowing credentials (cookies), and failing preflight requests
- login/OTP/token routes with no rate limit
- bursts of 401/403 responses from one IP (password guessing), and bursts of 429 responses

## Options

| Option | Default | Meaning |
|---|---|---|
| `port` | `4321` | Local dashboard + live SSE port (`false` = off, `0` = random) |
| `host` | `127.0.0.1` | Interface to bind (`0.0.0.0` automatically when remote IPs are allowed) |
| `uiDir` | bundled | Folder with a custom dashboard build |
| `audit` | `true` | Passive security audit |
| `silent` | `false` | Hide the startup line and port warnings |
| `dbSlowThresholdMs` | `100` | Queries slower than this are flagged |
| `slowRequestMs` | `500` | TTFB above this raises an alert |
| `eventLoopLagMs` | `50` | Event-loop p99 lag above this raises an alert |
| `memoryGrowthMbPerMin` | `2` | Steady heap growth above this (over 5 min) raises a leak alert |
| `secret` | – | Token for the dashboard (min 16 chars). Required when `allowIps` contains non-local addresses |
| `allowIps` | loopback | IPs or IPv4 CIDR ranges allowed to open the dashboard |
| `bufferSize` | `1000` | Events kept in memory (ring buffer) |
| `sampleIntervalMs` | `1000` | Loop / memory / CPU sampling interval |
| `serverTiming` | `true` | Add the `Server-Timing` header |
| `correlationHeader` | `x-request-id` | Header to read / echo the correlation id |
| `enabled` | `true` | `false` (or env `NODE_PULSE=off`) makes it a no-op |

License: MIT · https://pulse.spreadapps.in
