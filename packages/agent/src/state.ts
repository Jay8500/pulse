/**
 * One shared state bag per process.
 *
 * The package ships an ESM copy and a CJS copy. If an app loads both (e.g. `require` in one file,
 * `import` in a dependency) Node would create two separate module instances — two collectors, two
 * AsyncLocalStorages — and `trackQuery()` from one copy could not see the request context of the other.
 * `Symbol.for()` returns the same symbol across every module instance (it's a process-wide registry),
 * so both copies find the same bag on `globalThis`.
 */
const KEY = Symbol.for('@spreadapps/node-pulse');

type Bag = Record<string, unknown>;

function bag(): Bag {
  const g = globalThis as unknown as Record<symbol, Bag | undefined>;
  let b = g[KEY];
  if (!b) {
    b = Object.create(null) as Bag;
    g[KEY] = b;
  }
  return b;
}

/** Returns the process-wide value `name`, creating it once with `create`. */
export function shared<T>(name: string, create: () => T): T {
  const b = bag();
  if (!(name in b)) b[name] = create();
  return b[name] as T;
}

/** Forgets the process-wide value `name` (used by `closePulse()`). */
export function deleteShared(name: string): void {
  delete bag()[name];
}

/** Returns the process-wide value `name` if it was created, else `undefined`. */
export function peekShared<T>(name: string): T | undefined {
  return bag()[name] as T | undefined;
}
