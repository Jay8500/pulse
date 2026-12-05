/**
 * spreadpulse — zero-dependency, offline-first Node.js pulse. By Spread Apps.
 *
 *   import { spreadPulse, trackPg, trackQuery, getCorrelationId } from 'spreadpulse';
 *   app.use(spreadPulse({ dbSlowThresholdMs: 100 }));
 */
export { closePulse, spreadPulse, withPulse } from './middleware.js';
/** @deprecated old name from @spreadapps/node-pulse 0.1 — same function as spreadPulse. */
export { spreadPulse as nodePulse } from './middleware.js';
export { dashboardReady } from './server.js';
export type { DashboardInfo } from './server.js';
export { VERSION } from './version.js';
export type { NextFn, PulseMiddleware } from './middleware.js';
export { trackPg, trackQuery } from './db.js';
export type { TrackQueryOptions } from './db.js';
export { getCorrelationId } from './context.js';
export { getCollector, Collector } from './collector.js';
export { RingBuffer } from './ring-buffer.js';
export { classifyClient } from './client.js';
export { normalizePath } from './route.js';
export { sanitizeSql } from './sql.js';
export type * from './types.js';
