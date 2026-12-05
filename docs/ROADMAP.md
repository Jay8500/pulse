# Node Pulse — Roadmap (the one pending list)

## Phase 1 — Agent core telemetry ✅ (in review)
- [x] Monorepo (npm workspaces), CLAUDE.md, TypeScript base config
- [x] Dual ESM + CJS build with `exports` map, zero runtime deps
- [x] AsyncLocalStorage request context + correlation id (`x-request-id`)
- [x] Server-Timing TTFB split (`node`, `db`, `total`) with overlap-safe DB wall time
- [x] Event loop sampler (monitorEventLoopDelay + eventLoopUtilization), memory + GC sampler, CPU %
- [x] 1,000-event ring buffer + metric series buffer, route/query stats (bounded)
- [x] `trackQuery()` and `trackPg()` DB hooks, SQL literal stripping
- [x] Advisor: lag / memory growth / slow TTFB (DB vs Node) / slow query → cause + code fix
- [x] node:test suite for ESM + CJS

## Phase 2 — Local server + security
- [ ] HTTP server on 127.0.0.1:4321: `/sse` (Last-Event-ID resume), `/api/snapshot`, static `dist/ui`
- [ ] Token (`secret`) + `allowIps` guard (timing-safe compare)
- [ ] Express security auditor: Helmet / CORS / rate-limit missing, `x-powered-by`, 401/429 bursts per IP
- [ ] Locate `dist/ui` without `import.meta` (works in both ESM and CJS builds)
- [ ] `packages/demo-server` with lag / leak / slow SQL / auth-burst endpoints

## Phase 3 — UI (Angular 22 + Tailwind v4 PWA)
- [ ] `/` docs portal (engine.spreadapps.in style), install steps, compatibility, sandbox preview
- [ ] `/dashboard` 4 tabs, live SSE, sandbox (fake data) mode, offline PWA

## Phase 4 — Build + ship
- [ ] `npm run build` compiles UI into `packages/agent/dist/ui`
- [ ] `npm pack` check (files, size, no deps), publish under the `@spreadapps` npm org
- [ ] netlify.toml + GitHub Actions CI, Netlify site (badge off), DNS pulse.spreadapps.in
