# Node Pulse by Spread Apps

**See why your Node.js API is slow — in plain English.**
Add one line to your Express app. Node Pulse shows whether time goes to your code or your database, catches a blocked
event loop, memory leaks and security mistakes, and gives you the code to fix each one. Runs 100% on your own server.

- Website & live demo: **https://pulse.spreadapps.in**
- npm package: [`@spreadapps/node-pulse`](packages/agent) (zero dependencies, Node.js 18+, ESM + CommonJS)

```js
const { nodePulse } = require('@spreadapps/node-pulse');
app.use(nodePulse());            // then open http://localhost:4321/dashboard
```

## Repository

| Folder | What it is |
|---|---|
| [`packages/agent`](packages/agent) | The npm package: middleware, telemetry, local dashboard server, security auditor |
| [`packages/ui`](packages/ui) | Angular 22 + Tailwind v4 PWA: docs portal (`/`) and dashboard (`/dashboard`) |
| [`packages/demo-server`](packages/demo-server) | Express app that misbehaves on purpose |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | What is done and what is next |

## Develop

```bash
npm install
npm test              # agent tests (ESM, CJS, server)
npm run build         # agent + UI, UI copied into packages/agent/dist/ui
npm run demo          # demo app on :3000, dashboard on :4321
npm run traffic       # (second terminal) steady fake traffic
npm run dev:ui        # Angular dev server, proxies /api and /sse to :4321
npm run pack:check    # what would be published to npm
```

Pushing to `main` runs CI: tests on Node 18/20/22/24 → full build + `npm pack` check → deploy to
`pulse.spreadapps.in` (Netlify, using the `NETLIFY_AUTH_TOKEN` repo secret and [`netlify.toml`](netlify.toml)).

MIT © Spread Apps
