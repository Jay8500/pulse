# Spread Apps Node Pulse — working rules

Monorepo for **@spreadapps/node-pulse** (npm agent) and **pulse.spreadapps.in** (docs portal + dashboard).
Brand in visible text is always "Spread Apps" (two words); `spreadapps` only in URLs/package names.

## Layout (npm workspaces)
- `packages/agent/` — the published npm package. TypeScript → dual ESM (`dist/esm`) + CJS (`dist/cjs`).
- `packages/ui/` — Angular 22 + Tailwind v4 PWA: `/` docs portal (Netlify), `/dashboard` (served by the agent on :4321).
  Imports agent types + advice texts via the `@agent/*` path (no Node APIs allowed in those files). System fonts only,
  no external requests (the dashboard must work air-gapped). `SITE.onNpm` in `shared/site.ts` controls "publishing soon" notes.
- `packages/demo-server/` — Express 5 app that simulates lag, leaks, slow SQL, auth bursts (`npm run demo`, `npm run traffic`).
- `docs/ROADMAP.md` — the ONE pending list. Update it when a phase finishes.

## Hard rules for `packages/agent`
1. **Zero runtime dependencies.** `dependencies` in its package.json must stay empty/absent (a test enforces this).
   Only `node:*` built-ins: perf_hooks, async_hooks, http, os, fs, path, crypto (+ the `process` global).
2. **Node >= 18.0.0.** Don't use APIs newer than Node 18.0 (`@types/node` is pinned to 18 to catch this).
   No `import.meta` in shared source — the same source is also compiled to CJS.
3. **Never block the event loop; < 1 ms per request.** Hot path (middleware) does only: hrtime, randomUUID,
   ALS.run, one writeHead wrap. Anything heavier (classification, stats, alerts) runs on `finish`.
   All timers are `.unref()`-ed so the agent never keeps a process alive.
4. **Bounded memory.** Every Map/array has a cap (ring buffers, route/query/alert maps). No unbounded growth.
5. **Privacy.** Strip query strings from paths; strip literals from SQL before storing. Never store bodies or headers
   other than Origin / User-Agent / correlation id.
6. **Zero-cloud.** No network calls out of the agent, ever. Works on localhost and air-gapped servers.
7. **Every alert = plain-English cause + copy-paste Node.js fix** (see `src/advisor.ts`).
8. One shared state per process via `globalThis[Symbol.for('@spreadapps/node-pulse')]` (see `src/state.ts`) so ESM and
   CJS copies of the package share the same collector.
9. **Dashboard server is secure by default:** binds 127.0.0.1, remote `allowIps` require `secret`, Host-header guard
   without a secret, GET/HEAD only, never trusts X-Forwarded-For, CSP on every page. It must never crash or keep alive
   the host app (`unref`, EADDRINUSE → log once).
10. **CLI (`src/cli.ts`, bin `node-pulse`, `npx @spreadapps/node-pulse init`)** is the only place allowed to use
   node:readline and node:child_process. It must never edit a file without showing the lines and getting Y (or --yes),
   installs first and edits only if the install worked, and refuses (with the manual line) when unsure. Edits live in
   pure functions in `src/setup.ts` (tested in test/cli.test.mjs). No install scripts in package.json — ever.

## Commands
- `npm install` (root) · `npm run build` (agent + UI + copy) · `npm run typecheck` · `npm test` · `npm run demo` · `npm run pack:check`
- Deploy: Netlify site `spreadapps-pulse` → https://pulse.spreadapps.in (built from netlify.toml)
- Agent only: `npm run build -w @spreadapps/node-pulse`, `npm test -w @spreadapps/node-pulse`

## Conventions
- Source imports use `.js` extensions (`./ring-buffer.js`) — required by NodeNext ESM output.
- Edit files with Write/Edit (not sed) on Windows.
- Build phase by phase; explain the Node internals used at the end of each phase.
