// Copies the built dashboard (packages/ui/dist) into the npm package (packages/agent/dist/ui).
// Run after both builds:  npm run build
import { cpSync, existsSync, rmSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = new URL('../packages/ui/dist/', import.meta.url);
const to = new URL('../packages/agent/dist/ui/', import.meta.url);

if (!existsSync(new URL('index.html', from))) {
  console.error('copy-ui: packages/ui/dist/index.html not found — run the UI build first.');
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
// demo/ = the website's demo video (MBs) — only for pulse.spreadapps.in, never ship it inside the npm package.
const root = fileURLToPath(from);
cpSync(from, to, { recursive: true, filter: (src) => !src.endsWith('.map') && !/^demo([\\/]|$)/.test(relative(root, src)) });
console.log('copy-ui: dashboard copied into packages/agent/dist/ui');
