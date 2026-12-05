/** Nanosecond monotonic clock. Never jumps when the wall clock changes (NTP, DST). */
export const now = (): bigint => process.hrtime.bigint();

export const nsToMs = (ns: bigint): number => Number(ns) / 1e6;

export const round1 = (n: number): number => Math.round(n * 10) / 10;

export const toMb = (bytes: number): number => round1(bytes / 1048576);
