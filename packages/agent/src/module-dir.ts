/**
 * Folder of the compiled module (dist/esm or dist/cjs), used to find the bundled dashboard in dist/ui.
 *
 * ESM gets it from `import.meta.url`, CJS from `__dirname` — and neither syntax compiles in the other
 * format. So this placeholder is compiled as-is, and scripts/post-build.mjs overwrites the emitted
 * dist/esm/module-dir.js and dist/cjs/module-dir.js with the right one-liner for each format.
 */
export const moduleDir: string = process.cwd();
