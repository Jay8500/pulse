# Spread Pulse — Roadmap (the one pending list)

## Phase 1 — Agent core telemetry ✅
- [x] Monorepo (npm workspaces), CLAUDE.md, TypeScript base config
- [x] Dual ESM + CJS build with `exports` map, zero runtime deps
- [x] AsyncLocalStorage request context + correlation id (`x-request-id`)
- [x] Server-Timing TTFB split (`node`, `db`, `total`) with overlap-safe DB wall time
- [x] Event loop sampler (monitorEventLoopDelay + eventLoopUtilization), memory + GC sampler, CPU %
- [x] 1,000-event ring buffer + metric series buffer, route/query stats (bounded)
- [x] `trackQuery()` and `trackPg()` DB hooks, SQL literal stripping
- [x] Advisor: lag / memory growth / slow TTFB (DB vs Node) / slow query → cause + code fix
- [x] node:test suite for ESM + CJS

## Phase 2 — Local server + security ✅
- [x] HTTP server on 127.0.0.1:4321: `/sse` (Last-Event-ID resume), `/api/snapshot`, `/api/health`, static `dist/ui`
- [x] Token (`secret`) via Bearer / `?token=` → HMAC HttpOnly cookie, timing-safe compare, 10 wrong tokens/min limit
- [x] `allowIps` with IPv4 CIDR; remote access refuses to start without a secret; DNS-rebinding Host guard
- [x] Passive security auditor: Helmet headers, X-Powered-By, CORS (wildcard / reflect+credentials / failing preflight),
      auth routes without rate limit, 401/403 bursts per IP, 429 bursts
- [x] Locate `dist/ui` without `import.meta` (post-build writes a per-format `module-dir.js`)
- [x] Built-in fallback live page when the UI isn't built
- [x] `packages/demo-server` (Express 5): block, leak, slow SQL, N+1, parallel, auth burst, rate burst, CORS, secure mode, traffic generator
- [x] Fix: sampler reads in `setImmediate` so a block is never lost to `histogram.reset()` (8/8 blocks of 400 ms measured ≈ 400 ms)

### Known limits (document in UI)
- Cluster / PM2 cluster mode: workers share one port; the first one to bind owns the dashboard → others log "port busy".
  Future: per-worker port or primary aggregation.
- Pool clients connected before `trackPg(pool)` aren't patched — call it right after `new Pool()`.

## Phase 3 — UI (Angular 22 + Tailwind v4 PWA) ✅
- [x] `/` docs portal (engine.spreadapps.in style, plain English), install tabs, compatibility, privacy, options, FAQ
- [x] Spread Pulse logo (heartbeat line into the Spread Apps node + heart), favicon, PWA icons (sharp-rendered)
- [x] `/dashboard` 4 tabs: Overview & TTFB split · Event loop & memory · Slow routes & queries · Security & traffic
- [x] Live mode (SSE + `/api/stats` every 5 s, batched updates every 500 ms) and in-browser sandbox with 5 scenarios
- [x] Sandbox alert texts imported from the agent's own advisor files (single source of truth)
- [x] Hand-built SVG charts (line + crosshair tooltip, stacked Node/DB bars), validated 2-colour series pair
- [x] PWA (ngsw), system fonts only (works offline / air-gapped), `inlineCritical: false` for the agent CSP
- [x] Agent: `/api/stats`, `/` → `/dashboard` when UI bundled

## Phase 4 — Build + ship
- [x] `npm run build` = agent → UI → copy into `packages/agent/dist/ui` (agent clean keeps `dist/ui`)
- [x] `npm pack --dry-run`: 282 kB packed, dashboard included, zero dependencies
- [x] netlify.toml (SPA redirect, CSP, caching) + GitHub Actions CI (Node 18/20/22/24 + build + pack check)
- [x] Netlify site + pulse.spreadapps.in (badge off)
- [x] Auto-deploy: Netlify site linked to Jay8500/pulse (GitHub app, branch main) — like the other Spread Apps sites
- [x] Published `spreadpulse@0.1.0` to npm (2026-12-05, by owner with 2FA)
- [x] `SITE.onNpm = true` — "publishing soon" notes removed, site redeployed
- Next release: bump `version` in packages/agent/package.json **and** `src/version.ts` (a test checks they match),
  `npm run pack:check`, then `npm publish -w spreadpulse --access public`
- [ ] Later: npm trusted publishing from CI on version tags; add Pulse to spreadapps.in portfolio

## v0.2.0 — Interactive charts ✅ (publish pending)
- [x] Apache ECharts (Apache-2.0, free for any use, bundled — no CDN, works offline, CSP-safe), only in the lazy /dashboard chunk
- [x] Overview: health gauges (event loop, CPU, server errors), Node vs DB stacked bars, traffic timeline with zoom
- [x] Event loop & memory: zoomable timelines with alert line, heap vs RSS, CPU vs event-loop busy, GC pause bars
- [x] Routes: slowest-endpoints stacked bars, response-time heatmap (route × 10 s)
- [x] Security: client-type and status-code donuts, apps bar chart, failed logins per IP
- [x] Tooltip text from the API is HTML-escaped; validated palette; status = colour + word
- [x] `npx spreadpulse init`: asks for the server file, previews lines, installs, adds spreadPulse + trackPg (40 tests)
- [x] Published spreadpulse@0.2.0 (2026-12-05) — verified: `npx spreadpulse init` from npm in a fresh project
- [x] Site switched to spreadpulse (onNpm + cliReady)
- [ ] **Owner:** `npm deprecate @spreadapps/node-pulse "Renamed to spreadpulse - use: npx spreadpulse init"`

## v0.2.1 — Learn page + live event loop picture
- [x] /learn: Node.js from zero in simple English — 6 chapters, 26 short Q&As (process, port, npm install, node_modules, event loop, blocking I/O, thread pool, memory, middleware, TTFB, 5 whys)
- [x] Animated event loop (shared): live on the dashboard (spins / slows / stops red when blocked) and as an explainer with "Run blocking code" on /learn
- [x] Shared site header/footer, "Learn" in nav, home teaser, FAQ: two servers on one machine, mobile badge fix, Tailwind v4 important fix, deep-link scroll
- [ ] **Owner:** `npm publish -w spreadpulse --access public` for 0.2.1 (brings the event loop picture into users' dashboards), then set SITE.version = '0.2.1'

## Later ideas
- Fastify / Koa adapters · cluster-wide view · dark mode · export a report (PDF) · mysql2 / mongodb one-line hooks
