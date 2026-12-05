// Removes the previous JS build so stale files never get published.
// dist/ui (the dashboard, copied in by the root build) is kept.
import { rmSync } from 'node:fs';

for (const dir of ['esm', 'cjs']) {
  rmSync(new URL('../dist/' + dir, import.meta.url), { recursive: true, force: true });
}
