# Node Pulse — Roadmap (the one pending list)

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

## Phase 2 — Local server + security ✅ (in review)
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

## Phase 3 — UI (Angular 22 + Tailwind v4 PWA)
- [ ] `/` docs portal (engine.spreadapps.in style), install steps, compatibility, sandbox preview
- [ ] `/dashboard` 4 tabs, live SSE, sandbox (fake data) mode, offline PWA
- [ ] Build with `inlineCritical: false` — the agent's CSP (`script-src 'self'`) blocks Angular's inline `onload` CSS trick

## Phase 4 — Build + ship
- [ ] `npm run build` compiles UI into `packages/agent/dist/ui`
- [ ] `npm pack` check (files, size, no deps), publish under the `@spreadapps` npm org
- [ ] netlify.toml + GitHub Actions CI, Netlify site (badge off), DNS pulse.spreadapps.in
