// Runs after both tsc builds.
import { writeFileSync } from 'node:fs';

const dist = (p) => new URL(`../dist/${p}`, import.meta.url);

// 1) The package is "type": "module", so Node would read dist/cjs/*.js as ESM.
//    A nested package.json flips that folder back to CommonJS.
writeFileSync(dist('cjs/package.json'), JSON.stringify({ type: 'commonjs' }, null, 2) + '\n');

// 2) Format-specific "where am I" (see src/module-dir.ts).
writeFileSync(
  dist('esm/module-dir.js'),
  [
    "import { dirname } from 'node:path';",
    "import { fileURLToPath } from 'node:url';",
    'export const moduleDir = dirname(fileURLToPath(import.meta.url));',
    '',
  ].join('\n'),
);
writeFileSync(
  dist('cjs/module-dir.js'),
  [
    '"use strict";',
    'Object.defineProperty(exports, "__esModule", { value: true });',
    'exports.moduleDir = __dirname;',
    '',
  ].join('\n'),
);
