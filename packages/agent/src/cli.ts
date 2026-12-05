#!/usr/bin/env node
/**
 * npx @spreadapps/node-pulse init
 *
 * Run in your project's root folder. Asks which file starts your server, shows exactly what it will add,
 * installs the package and adds one line — only after you say yes. Never edits anything silently.
 * Built-ins only: fs, path, readline, child_process.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { addMiddleware, addPgTracking, detectServer, usesPg, withEol, type EditResult } from './setup.js';
import { VERSION } from './version.js';

const PKG = '@spreadapps/node-pulse';
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.angular', '.next', '.nuxt', 'out', 'tmp', '.cache', 'public', 'www']);
const CODE_FILE = /\.(c|m)?(j|t)s$/i;
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]s$/i;

// ── tiny terminal helpers ───────────────────────────────────────────────────
const color = process.stdout.isTTY && !process.env['NO_COLOR'];
const paint = (code: string) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = paint('32');
const teal = paint('36');
const dim = paint('2');
const bold = paint('1');
const red = paint('31');
const say = (s = '') => process.stdout.write(s + '\n');

interface Args {
  command: string;
  yes: boolean;
  file?: string;
  install: boolean;
  from?: string;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { command: 'init', yes: false, install: true, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i]!;
    if (v === '--yes' || v === '-y') a.yes = true;
    else if (v === '--file') a.file = argv[++i];
    else if (v === '--no-install') a.install = false;
    else if (v === '--from') a.from = argv[++i];
    else if (v === '--dry-run') a.dryRun = true;
    else if (v === '--version' || v === '-v') a.command = 'version';
    else if (v === '--help' || v === '-h' || v === 'help') a.command = 'help';
    else if (!v.startsWith('-')) a.command = v;
  }
  return a;
}

function help(): void {
  say(`${bold('Node Pulse')} ${dim('v' + VERSION)} — by Spread Apps`);
  say();
  say(`  ${teal('npx ' + PKG + ' init')}     set up Node Pulse in this project (asks before changing anything)`);
  say();
  say('  Options:');
  say('    --file <path>    the file that creates your server (skips the question)');
  say('    --yes, -y        answer yes to every question');
  say('    --no-install     only edit the file, do not install the package');
  say('    --dry-run        show what would change, change nothing');
  say();
  say(`  Docs: ${teal('https://pulse.spreadapps.in')}`);
}

// ── questions ───────────────────────────────────────────────────────────────
const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
function ask(q: string): Promise<string> {
  if (!rl) return Promise.resolve('');
  return new Promise((r) => rl.question(q, (ans) => r(ans.trim())));
}
async function confirm(q: string, args: Args): Promise<boolean> {
  if (args.yes) return true;
  const ans = (await ask(`${q} ${dim('(Y/n)')} `)).toLowerCase();
  return ans === '' || ans === 'y' || ans === 'yes';
}

// ── project scan ────────────────────────────────────────────────────────────
interface Candidate {
  file: string; // relative
  kind: string;
}

function scan(root: string): { servers: Candidate[]; pools: string[] } {
  const servers: Candidate[] = [];
  const pools: string[] = [];
  let seen = 0;
  const walk = (dir: string, depth: number): void => {
    if (depth > 4 || seen > 3000) return;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name.startsWith('.') && name !== '.') continue;
      const full = join(dir, name);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(full, depth + 1);
        continue;
      }
      if (!CODE_FILE.test(name) || TEST_FILE.test(name) || name.endsWith('.d.ts') || st.size > 512_000) continue;
      seen++;
      const src = readFileSync(full, 'utf8');
      const rel = relative(root, full).split(sep).join('/');
      const kind = detectServer(src);
      if (kind === 'express') servers.push({ file: rel, kind: 'Express' });
      else if (kind === 'nest') servers.push({ file: rel, kind: 'NestJS' });
      else if (kind === 'http') servers.push({ file: rel, kind: 'node:http' });
      if (usesPg(src)) pools.push(rel);
    }
  };
  walk(root, 0);
  const rank = (c: Candidate) => (c.kind === 'node:http' ? 2 : 0) + (/(^|\/)(server|app|index|main)\.[cm]?[jt]s$/.test(c.file) ? 0 : 1);
  servers.sort((a, b) => rank(a) - rank(b) || a.file.length - b.file.length);
  return { servers, pools };
}

function packageManager(root: string): { name: string; add: string } {
  if (existsSync(join(root, 'pnpm-lock.yaml'))) return { name: 'pnpm', add: 'pnpm add' };
  if (existsSync(join(root, 'yarn.lock'))) return { name: 'yarn', add: 'yarn add' };
  if (existsSync(join(root, 'bun.lockb')) || existsSync(join(root, 'bun.lock'))) return { name: 'bun', add: 'bun add' };
  return { name: 'npm', add: 'npm install' };
}

function preview(file: string, r: EditResult): void {
  say(`  ${bold(file)}${r.afterLine ? dim(`  (after line ${r.afterLine})`) : ''}`);
  for (const l of r.added) say(`  ${green('+ ' + l)}`);
}

function manualSteps(): void {
  say(`  Add these two lines to the file that creates your server, before your routes:`);
  say(`  ${green("const { nodePulse } = require('" + PKG + "');")}   ${dim("// or: import { nodePulse } from '" + PKG + "'")}`);
  say(`  ${green('app.use(nodePulse());')}`);
}

// ── init ────────────────────────────────────────────────────────────────────
async function init(args: Args): Promise<number> {
  const root = process.cwd();
  say();
  say(`  ${teal('●')} ${bold('Node Pulse setup')} ${dim('v' + VERSION + ' · by Spread Apps')}`);
  say();

  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath)) {
    say(`  ${red('✖')} No package.json here. Run this in your project's root folder (where package.json is).`);
    return 1;
  }
  let pkg: { name?: string; type?: string; dependencies?: Record<string, string> } = {};
  try {
    pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  } catch {
    say(`  ${red('✖')} package.json could not be read.`);
    return 1;
  }
  say(`  Project: ${bold(pkg.name ?? basename(root))} ${dim(root)}`);

  if (!rl && !args.yes) {
    say(`  This terminal can't answer questions. Run again with ${teal('--yes --file <path>')}, or:`);
    manualSteps();
    return 2;
  }

  // 1) Which file?
  const { servers, pools } = scan(root);
  let file = args.file;
  if (!file) {
    say();
    if (servers.length) {
      say('  Which file creates your server?');
      servers.slice(0, 9).forEach((c, i) => say(`    ${teal(String(i + 1) + ')')} ${c.file}  ${dim('(' + c.kind + ')')}`));
      say(`    ${teal('0)')} Other — type the path`);
      const ans = args.yes ? '1' : (await ask(`  Choose ${dim('[1]')}: `)) || '1';
      const n = Number(ans);
      if (Number.isInteger(n) && n >= 1 && n <= Math.min(9, servers.length)) file = servers[n - 1]!.file;
      else if (n === 0) file = await ask('  Path to the file (from this folder): ');
      else file = ans; // they typed a path directly
    } else {
      say(`  I couldn't find "express()" or "NestFactory.create" in this project.`);
      file = await ask(`  Path to the file that creates your server ${dim('(e.g. src/server.js)')}: `);
    }
  }
  if (!file) {
    say(`  ${red('✖')} No file chosen. Nothing changed.`);
    return 1;
  }
  const full = resolve(root, file);
  if (!full.startsWith(root + sep) || !existsSync(full) || !statSync(full).isFile()) {
    say(`  ${red('✖')} "${file}" is not a file inside this project. Nothing changed.`);
    return 1;
  }
  const rel = relative(root, full).split(sep).join('/');

  // 2) Plan edits
  const edits = new Map<string, { original: string; result: EditResult }>();
  const original = readFileSync(full, 'utf8');
  const main = addMiddleware(original.replace(/\r\n/g, '\n'), rel, pkg.type);
  say();
  if (!main.ok) {
    say(`  ${red('✖')} ${main.reason}`);
    manualSteps();
    return 1;
  }
  if (!main.added.length) say(`  ${green('✔')} ${main.reason}`);
  else edits.set(full, { original, result: main });

  // 3) Optional: PostgreSQL timing
  const poolFiles = pools.includes(rel) ? [rel, ...pools.filter((p) => p !== rel)] : pools;
  for (const pf of poolFiles.slice(0, 3)) {
    const pFull = resolve(root, pf);
    const current = edits.get(pFull)?.result.output ?? readFileSync(pFull, 'utf8').replace(/\r\n/g, '\n');
    const pg = addPgTracking(current, pf, pkg.type);
    if (!pg.ok || !pg.added.length) continue;
    if (await confirm(`  PostgreSQL found in ${bold(pf)}. Also time your database queries?`, args)) {
      const prev = edits.get(pFull);
      edits.set(pFull, {
        original: prev?.original ?? readFileSync(pFull, 'utf8'),
        result: { ...pg, added: [...(prev?.result.added ?? []), ...pg.added], afterLine: prev?.result.afterLine ?? pg.afterLine },
      });
    }
  }

  // 4) Preview + confirm
  const alreadyInstalled = Boolean(pkg.dependencies?.[PKG]);
  const pm = packageManager(root);
  const spec = args.from ?? PKG;
  const willInstall = args.install && !alreadyInstalled;
  if (!edits.size && !willInstall) {
    say(`  ${green('✔')} Everything is already set up. Start your app and open ${teal('http://localhost:4321/dashboard')}`);
    return 0;
  }
  say();
  say('  This will:');
  if (willInstall) say(`  ${teal('•')} run ${bold(`${pm.add} ${spec}`)}`);
  for (const [f, e] of edits) {
    say(`  ${teal('•')} add ${e.result.added.length} line${e.result.added.length === 1 ? '' : 's'} to:`);
    preview(relative(root, f).split(sep).join('/'), e.result);
  }
  say();
  if (args.dryRun) {
    say(`  ${dim('Dry run — nothing changed.')}`);
    return 0;
  }
  if (!(await confirm('  Go ahead?', args))) {
    say('  Nothing changed.');
    return 0;
  }

  // 5) Install first; only edit files if the install worked.
  if (willInstall) {
    say();
    const res = spawnSync(`${pm.add} ${JSON.stringify(spec)}`, { cwd: root, stdio: 'inherit', shell: true });
    if (res.status !== 0) {
      say(`  ${red('✖')} Install failed, so no files were changed. Fix the error above and run init again.`);
      return 1;
    }
    say(`  ${green('✔')} Installed ${PKG}`);
  }
  for (const [f, e] of edits) {
    writeFileSync(f, withEol(e.original, e.result.output));
    say(`  ${green('✔')} Updated ${relative(root, f).split(sep).join('/')}`);
  }
  say();
  say(`  ${bold('Done!')} Start your app as usual, then open ${teal('http://localhost:4321/dashboard')}`);
  say(`  ${dim('Undo anytime: remove the added lines (git diff shows them).')}`);
  say();
  return 0;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  let code = 0;
  if (args.command === 'version') say(VERSION);
  else if (args.command === 'help') help();
  else if (args.command === 'init') code = await init(args);
  else {
    say(`Unknown command "${args.command}".`);
    help();
    code = 1;
  }
  rl?.close();
  process.exitCode = code;
}

void main();
