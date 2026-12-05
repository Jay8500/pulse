/**
 * Source-code edits for `npx spreadpulse init`. Pure functions (string in → string out), so they are
 * easy to test and never touch the disk. They only edit when they are sure; otherwise they return a reason and the
 * CLI prints the manual line instead.
 */

export type ModuleStyle = 'esm' | 'cjs';
export type AppKind = 'express' | 'nest';

export interface EditResult {
  ok: boolean;
  output: string;
  /** Lines that were added, for the preview. */
  added: string[];
  /** Human reason when ok === false (or a note when nothing had to change). */
  reason?: string;
  /** 1-based line the main insertion follows, for the preview. */
  afterLine?: number;
}

const PKG = 'spreadpulse';

export function detectStyle(src: string, file: string, pkgType?: string): ModuleStyle {
  if (/\.(ts|mts|mjs|tsx)$/i.test(file)) return 'esm';
  if (/\.cjs$/i.test(file)) return 'cjs';
  if (/^\s*import\s[\s\S]*?from\s+['"]/m.test(src)) return 'esm';
  if (/\brequire\(\s*['"]/.test(src)) return 'cjs';
  return pkgType === 'module' ? 'esm' : 'cjs';
}

/** What kind of server a file creates, if any. */
export function detectServer(src: string): AppKind | 'http' | undefined {
  if (/NestFactory\.create\b/.test(src)) return 'nest';
  if (/\bexpress\(\s*\)/.test(src)) return 'express';
  if (/\b(?:http|https)\.createServer\(/.test(src)) return 'http';
  return undefined;
}

export function usesPg(src: string): boolean {
  return /\bnew\s+(?:pg\.)?Pool\(/.test(src);
}

/** Index of the `)` matching the `(` at `open`, skipping strings, template literals and comments. -1 if not found. */
export function matchParen(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? src.length : nl;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

const lineStart = (src: string, idx: number): number => src.lastIndexOf('\n', idx - 1) + 1;
const lineEnd = (src: string, idx: number): number => {
  const nl = src.indexOf('\n', idx);
  return nl === -1 ? src.length : nl;
};
const lineNumber = (src: string, idx: number): number => src.slice(0, idx).split('\n').length;
const indentOf = (src: string, idx: number): string => /^[ \t]*/.exec(src.slice(lineStart(src, idx)))![0];

/** Finds `const <name> = <creator>(...)` and returns the name and the end of that (possibly multi-line) statement. */
function findCreation(src: string, re: RegExp): { name: string; start: number; end: number } | undefined {
  const m = re.exec(src);
  if (!m || m[1] === undefined) return undefined;
  const open = src.indexOf('(', m.index + m[0].length - 1);
  if (open === -1) return undefined;
  const close = matchParen(src, open);
  if (close === -1) return undefined;
  return { name: m[1], start: m.index, end: lineEnd(src, close) };
}

const IDENT = '([A-Za-z_$][\\w$]*)';
const TYPE_ANN = '(?:\\s*:\\s*[^=;\\n]+)?';
const EXPRESS_RE = new RegExp(`(?:const|let|var)\\s+${IDENT}${TYPE_ANN}\\s*=\\s*express\\(`);
const NEST_RE = new RegExp(`(?:const|let|var)\\s+${IDENT}${TYPE_ANN}\\s*=\\s*await\\s+NestFactory\\.create(?:<[^>]*>)?\\(`);
const POOL_RE = new RegExp(`(?:const|let|var)\\s+${IDENT}${TYPE_ANN}\\s*=\\s*new\\s+(?:pg\\.)?Pool\\(`);

const IMPORT_BLOCK = /^(?:import\s[\s\S]*?from\s*['"][^'"\n]+['"];?|import\s+['"][^'"\n]+['"];?|(?:const|let|var)\s+[^=\n]+=\s*require\(\s*['"][^'"\n]+['"]\s*\)[^\n]*)[ \t]*$/gm;

/** Adds `names` to an existing spreadpulse import, or inserts a new import after the last top import/require. */
export function ensureImport(src: string, style: ModuleStyle, names: string[], before = src.length): { output: string; added: string[] } {
  const esmExisting = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*['"]${PKG.replace('/', '\\/')}['"]`).exec(src);
  const cjsExisting = new RegExp(`\\{([^}]*)\\}\\s*=\\s*require\\(\\s*['"]${PKG.replace('/', '\\/')}['"]\\s*\\)`).exec(src);
  const existing = esmExisting ?? cjsExisting;
  if (existing) {
    const have = existing[1]!.split(',').map((s) => s.trim()).filter(Boolean);
    const missing = names.filter((n) => !have.includes(n));
    if (!missing.length) return { output: src, added: [] };
    const list = [...have, ...missing].join(', ');
    const open = existing.index + existing[0].indexOf('{');
    const close = existing.index + existing[0].indexOf('}');
    const output = src.slice(0, open) + `{ ${list} }` + src.slice(close + 1);
    const ls = lineStart(output, open);
    return { output, added: [output.slice(ls, lineEnd(output, open)).trim()] };
  }

  const line = style === 'esm'
    ? `import { ${names.join(', ')} } from '${PKG}';`
    : `const { ${names.join(', ')} } = require('${PKG}');`;

  let insertAt = -1;
  IMPORT_BLOCK.lastIndex = 0;
  for (let m = IMPORT_BLOCK.exec(src); m; m = IMPORT_BLOCK.exec(src)) {
    if (m.index >= before) break;
    insertAt = m.index + m[0].length;
  }
  if (insertAt === -1) {
    // top of file, after a shebang / 'use strict'
    const head = /^(?:#![^\n]*\n)?(?:\s*['"]use strict['"];?[^\n]*\n)?/.exec(src)![0];
    return { output: src.slice(0, head.length) + line + '\n' + src.slice(head.length), added: [line] };
  }
  return { output: src.slice(0, insertAt) + '\n' + line + src.slice(insertAt), added: [line] };
}

/** Adds the import and `<app>.use(spreadPulse());` right after the Express app / Nest app is created. */
export function addMiddleware(src: string, file: string, pkgType?: string): EditResult {
  if (/\b(?:spreadPulse|nodePulse)\s*\(/.test(src)) return { ok: true, output: src, added: [], reason: 'Spread Pulse is already added to this file.' };
  const kind = detectServer(src);
  if (kind === 'http') {
    return { ok: false, output: src, added: [], reason: 'This file uses http.createServer. Wrap your handler instead: http.createServer(withPulse(handler)).' };
  }
  const found = kind === 'nest' ? findCreation(src, NEST_RE) : findCreation(src, EXPRESS_RE);
  if (!found) {
    return { ok: false, output: src, added: [], reason: 'Could not find "const app = express()" or "NestFactory.create" in this file.' };
  }
  const style = detectStyle(src, file, pkgType);
  const indent = indentOf(src, found.start);
  const useLine = `${indent}${found.name}.use(spreadPulse());`;
  const afterLine = lineNumber(src, found.end);

  // Insert the use() line first (positions after it don't matter), then the import above it.
  let output = src.slice(0, found.end) + '\n' + useLine + src.slice(found.end);
  const imp = ensureImport(output, style, ['spreadPulse'], found.start);
  output = imp.output;
  return { ok: true, output, added: [...imp.added, useLine.trim()], afterLine };
}

/** Adds `trackPg(<pool>);` right after `const <pool> = new Pool(...)` (single or multi-line). */
export function addPgTracking(src: string, file: string, pkgType?: string): EditResult {
  if (/\btrackPg\s*\(/.test(src)) return { ok: true, output: src, added: [], reason: 'Database tracking is already added to this file.' };
  const found = findCreation(src, POOL_RE);
  if (!found) return { ok: false, output: src, added: [], reason: 'Could not find "const pool = new Pool(...)" in this file.' };
  const style = detectStyle(src, file, pkgType);
  const indent = indentOf(src, found.start);
  const trackLine = `${indent}trackPg(${found.name});`;
  const afterLine = lineNumber(src, found.end);
  let output = src.slice(0, found.end) + '\n' + trackLine + src.slice(found.end);
  const imp = ensureImport(output, style, ['trackPg'], found.start);
  output = imp.output;
  return { ok: true, output, added: [...imp.added, trackLine.trim()], afterLine };
}

/** Keep the file's own line endings. */
export function withEol(original: string, edited: string): string {
  return original.includes('\r\n') ? edited.replace(/\r?\n/g, '\r\n') : edited;
}
