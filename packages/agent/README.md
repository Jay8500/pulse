# @spreadapps/node-pulse

Zero-dependency, offline-first performance pulse for Node.js APIs. By Spread Apps.
Runs 100% on your server — no cloud, no account, works air-gapped.

- **TTFB split** — W3C `Server-Timing` header shows Node.js time vs database time for every response (open DevTools → Network → Timing).
- **Event loop lag**, **memory growth / leak detection**, GC pauses, CPU.
- **Slow routes & slow queries** with SQL literals stripped.
- Every alert comes with a plain-English cause and a copy-paste fix.
- Node.js >= 18, ESM + CommonJS, Express / Connect / plain `http`.

## Install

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

## Options

| Option | Default | Meaning |
|---|---|---|
| `port` | `4321` | Local dashboard + live SSE port |
| `dbSlowThresholdMs` | `100` | Queries slower than this are flagged |
| `slowRequestMs` | `500` | TTFB above this raises an alert |
| `eventLoopLagMs` | `50` | Event-loop p99 lag above this raises an alert |
| `memoryGrowthMbPerMin` | `2` | Steady heap growth above this (over 5 min) raises a leak alert |
| `secret` | – | Token for the dashboard (min 16 chars) |
| `allowIps` | loopback | IPs allowed to open the dashboard |
| `bufferSize` | `1000` | Events kept in memory (ring buffer) |
| `sampleIntervalMs` | `1000` | Loop / memory / CPU sampling interval |
| `serverTiming` | `true` | Add the `Server-Timing` header |
| `correlationHeader` | `x-request-id` | Header to read / echo the correlation id |
| `enabled` | `true` | `false` (or env `NODE_PULSE=off`) makes it a no-op |

License: MIT · https://pulse.spreadapps.in
