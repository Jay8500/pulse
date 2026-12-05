import { allowsRemote } from './net.js';
import type { SpreadPulseOptions, ResolvedOptions } from './types.js';

const LOOPBACK = ['127.0.0.1', '::1'];

function positive(name: string, value: number | undefined, fallback: number, min = 0): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= min) {
    throw new TypeError(`spreadpulse: "${name}" must be a number greater than ${min}, got ${String(value)}`);
  }
  return value;
}

function resolvePort(port: number | false | undefined): number | false {
  if (port === false) return false;
  if (port === undefined) return 4321;
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new TypeError(`spreadpulse: "port" must be an integer 0-65535 or false, got ${String(port)}`);
  }
  return port;
}

export function resolveOptions(o: SpreadPulseOptions = {}): ResolvedOptions {
  if (o.secret !== undefined && (typeof o.secret !== 'string' || o.secret.length < 16)) {
    throw new TypeError('spreadpulse: "secret" must be a string of at least 16 characters');
  }
  if (o.allowIps !== undefined && (!Array.isArray(o.allowIps) || o.allowIps.some((ip) => typeof ip !== 'string'))) {
    throw new TypeError('spreadpulse: "allowIps" must be an array of IP strings');
  }
  const allowIps = o.allowIps?.length ? [...o.allowIps] : [...LOOPBACK];
  const remote = allowsRemote(allowIps);
  if (remote && !o.secret) {
    // Telemetry shows routes, SQL shapes and client IPs. Never expose it to a network without a token.
    throw new TypeError('spreadpulse: "allowIps" includes non-local addresses, so "secret" is required');
  }
  return {
    port: resolvePort(o.port),
    host: o.host ?? (remote ? '0.0.0.0' : '127.0.0.1'),
    uiDir: o.uiDir,
    audit: o.audit ?? true,
    silent: o.silent ?? false,
    dbSlowThresholdMs: positive('dbSlowThresholdMs', o.dbSlowThresholdMs, 100),
    slowRequestMs: positive('slowRequestMs', o.slowRequestMs, 500),
    eventLoopLagMs: positive('eventLoopLagMs', o.eventLoopLagMs, 50),
    memoryGrowthMbPerMin: positive('memoryGrowthMbPerMin', o.memoryGrowthMbPerMin, 2),
    secret: o.secret,
    allowIps,
    bufferSize: Math.floor(positive('bufferSize', o.bufferSize, 1000, 9)),
    sampleIntervalMs: positive('sampleIntervalMs', o.sampleIntervalMs, 1000, 249),
    serverTiming: o.serverTiming ?? true,
    correlationHeader: (o.correlationHeader ?? 'x-request-id').toLowerCase(),
    enabled: o.enabled ?? (process.env['SPREAD_PULSE'] !== 'off' && process.env['NODE_PULSE'] !== 'off'),
  };
}
