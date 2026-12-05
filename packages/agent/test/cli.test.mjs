import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addMiddleware, addPgTracking, detectStyle, matchParen } from '../dist/esm/setup.js';

const CLI = fileURLToPath(new URL('../dist/cjs/cli.js', import.meta.url));

test('Express + require: import after the last require, use() right after express()', () => {
  const src = `const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.get('/', (req, res) => res.send('hi'));
app.listen(3000);
`;
  const r = addMiddleware(src, 'server.js');
  assert.equal(r.ok, true);
  assert.equal(r.output, `const express = require('express');
const cors = require('cors');
const { nodePulse } = require('@spreadapps/node-pulse');

const app = express();
app.use(nodePulse());
app.use(cors());
app.get('/', (req, res) => res.send('hi'));
app.listen(3000);
`);
  assert.equal(r.afterLine, 4);
});

test('Express + import (ESM / TypeScript) with a type annotation and indentation', () => {
  const src = `import express, { type Express } from 'express';
import helmet from 'helmet';

export function createApp() {
  const server: Express = express();
  server.use(helmet());
  return server;
}
`;
  const r = addMiddleware(src, 'src/app.ts');
  assert.equal(r.ok, true);
  assert.match(r.output, /import helmet from 'helmet';\nimport \{ nodePulse \} from '@spreadapps\/node-pulse';\n/);
  assert.match(r.output, /  const server: Express = express\(\);\n  server\.use\(nodePulse\(\)\);\n/);
});

test('NestJS: multi-line NestFactory.create', () => {
  const src = `import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    cors: true,
  });
  await app.listen(3000);
}
bootstrap();
`;
  const r = addMiddleware(src, 'src/main.ts');
  assert.equal(r.ok, true);
  assert.match(r.output, /    cors: true,\n  \}\);\n  app\.use\(nodePulse\(\)\);\n  await app\.listen/);
  assert.match(r.output, /from '\.\/app\.module';\nimport \{ nodePulse \} from '@spreadapps\/node-pulse';/);
});

test('PostgreSQL: trackPg after a multi-line Pool, merged into the existing import', () => {
  let src = `const express = require('express');
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL, // "quoted (paren" in comment
  max: 10,
});
const app = express();
`;
  src = addMiddleware(src, 'server.js').output;
  const r = addPgTracking(src, 'server.js');
  assert.equal(r.ok, true);
  assert.match(r.output, /const \{ nodePulse, trackPg \} = require\('@spreadapps\/node-pulse'\);/);
  assert.match(r.output, /  max: 10,\n\}\);\ntrackPg\(pool\);\n/);
  assert.equal((r.output.match(/@spreadapps\/node-pulse/g) ?? []).length, 1, 'one import line, not two');
});

test('running twice changes nothing (idempotent)', () => {
  const once = addMiddleware(`const express = require('express');\nconst app = express();\n`, 'a.js').output;
  const twice = addMiddleware(once, 'a.js');
  assert.equal(twice.output, once);
  assert.equal(twice.added.length, 0);
});

test('unknown shapes are refused with a reason, never guessed', () => {
  const http = addMiddleware(`const http = require('http');\nhttp.createServer((q, s) => s.end()).listen(1);\n`, 'a.js');
  assert.equal(http.ok, false);
  assert.match(http.reason, /withPulse/);
  const none = addMiddleware(`console.log('hello');\n`, 'a.js');
  assert.equal(none.ok, false);
});

test('helpers: style detection and paren matching', () => {
  assert.equal(detectStyle('', 'x.ts'), 'esm');
  assert.equal(detectStyle("const a = require('a')", 'x.js'), 'cjs');
  assert.equal(detectStyle('', 'x.js', 'module'), 'esm');
  const s = "f(a, ')', `(`, (b))";
  assert.equal(matchParen(s, 1), s.length - 1);
});

test('CLI end-to-end: --yes --file --no-install edits the file and keeps CRLF', () => {
  const dir = mkdtempSync(join(tmpdir(), 'np-init-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'demo-api', dependencies: { express: '^5.0.0' } }));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'server.js'), "const express = require('express');\r\nconst app = express();\r\napp.listen(3000);\r\n");
  const res = spawnSync(process.execPath, [CLI, 'init', '--yes', '--file', 'src/server.js', '--no-install'], { cwd: dir, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const out = readFileSync(join(dir, 'src', 'server.js'), 'utf8');
  assert.equal(out, "const express = require('express');\r\nconst { nodePulse } = require('@spreadapps/node-pulse');\r\nconst app = express();\r\napp.use(nodePulse());\r\napp.listen(3000);\r\n");
  assert.match(res.stdout, /Updated src\/server\.js/);
});

test('CLI: finds the server file itself and refuses files outside the project', () => {
  const dir = mkdtempSync(join(tmpdir(), 'np-init-'));
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  writeFileSync(join(dir, 'app.js'), "const express = require('express');\nconst app = express();\n");
  const dry = spawnSync(process.execPath, [CLI, 'init', '--yes', '--no-install', '--dry-run'], { cwd: dir, encoding: 'utf8' });
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /app\.js/);
  assert.match(dry.stdout, /Dry run/);
  assert.equal(readFileSync(join(dir, 'app.js'), 'utf8').includes('nodePulse'), false, 'dry run changes nothing');

  const outside = spawnSync(process.execPath, [CLI, 'init', '--yes', '--no-install', '--file', '../etc/passwd'], { cwd: dir, encoding: 'utf8' });
  assert.equal(outside.status, 1);
  assert.match(outside.stdout, /not a file inside this project/);
});

test('CLI: no package.json → clear message, exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'np-init-'));
  const res = spawnSync(process.execPath, [CLI, 'init', '--yes'], { cwd: dir, encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stdout, /root folder/);
});
