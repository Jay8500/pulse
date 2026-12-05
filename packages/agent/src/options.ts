import type { NodePulseOptions, ResolvedOptions } from './types.js';

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

function positive(name: string, value: number | undefined, fallback: number, min = 0): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= min) {
    throw new TypeError(`node-pulse: "${name}" must be a number greater than ${min}, got ${String(value)}`);
  }
  return value;
}

export function resolveOptions(o: NodePulseOptions = {}): ResolvedOptions {
  const port = positive('port', o.port, 4321);
  if (!Number.isInteger(port) || port > 65535) {
    throw new TypeError(`node-pulse: "port" must be an integer 1-65535, got ${port}`);
  }
  if (o.secret !== undefined && (typeof o.secret !== 'string' || o.secret.length < 16)) {
    throw new TypeError('node-pulse: "secret" must be a string of at least 16 characters');
  }
  return {
    port,
    dbSlowThresholdMs: positive('dbSlowThresholdMs', o.dbSlowThresholdMs, 100),
    slowRequestMs: positive('slowRequestMs', o.slowRequestMs, 500),
    eventLoopLagMs: positive('eventLoopLagMs', o.eventLoopLagMs, 50),
    memoryGrowthMbPerMin: positive('memoryGrowthMbPerMin', o.memoryGrowthMbPerMin, 2),
    secret: o.secret,
    allowIps: o.allowIps?.length ? [...o.allowIps] : [...LOOPBACK],
    bufferSize: Math.floor(positive('bufferSize', o.bufferSize, 1000, 9)),
    sampleIntervalMs: positive('sampleIntervalMs', o.sampleIntervalMs, 1000, 249),
    serverTiming: o.serverTiming ?? true,
    correlationHeader: (o.correlationHeader ?? 'x-request-id').toLowerCase(),
    enabled: o.enabled ?? process.env['NODE_PULSE'] !== 'off',
  };
}
