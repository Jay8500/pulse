/** IP + Host helpers for the dashboard guard. Pure functions, no I/O. */

/** `::ffff:127.0.0.1` → `127.0.0.1`, `fe80::1%eth0` → `fe80::1`, lower-case. */
export function normalizeIp(ip: string | undefined): string {
  if (!ip) return '';
  let s = ip.trim().toLowerCase();
  if (s.startsWith('::ffff:') && s.includes('.')) s = s.slice(7); // IPv4-mapped IPv6
  const zone = s.indexOf('%');
  if (zone !== -1) s = s.slice(0, zone);
  return s;
}

export function isLoopback(ip: string | undefined): boolean {
  const n = normalizeIp(ip);
  return n === '::1' || n.startsWith('127.');
}

function ipv4ToInt(ip: string): number | undefined {
  const parts = ip.split('.');
  if (parts.length !== 4) return undefined;
  let out = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return undefined;
    const n = Number(p);
    if (n > 255) return undefined;
    out = out * 256 + n;
  }
  return out;
}

/** Exact IP match, any-loopback match, or IPv4 CIDR (`192.168.1.0/24`). */
export function ipMatches(ip: string | undefined, rule: string): boolean {
  const n = normalizeIp(ip);
  if (!n) return false;
  const r = rule.trim().toLowerCase();
  const slash = r.indexOf('/');
  if (slash !== -1) {
    const bits = Number(r.slice(slash + 1));
    const a = ipv4ToInt(n);
    const b = ipv4ToInt(normalizeIp(r.slice(0, slash)));
    if (a === undefined || b === undefined || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    if (bits === 0) return true;
    const mask = (0xffffffff << (32 - bits)) >>> 0;
    return ((a & mask) >>> 0) === ((b & mask) >>> 0);
  }
  const target = normalizeIp(r);
  return n === target || (isLoopback(n) && isLoopback(target));
}

export function isIpAllowed(ip: string | undefined, rules: string[]): boolean {
  return rules.some((rule) => ipMatches(ip, rule));
}

/** True when any rule lets in a non-loopback address. */
export function allowsRemote(rules: string[]): boolean {
  return rules.some((rule) => !isLoopback(rule.split('/')[0]));
}

/**
 * DNS-rebinding guard. A malicious web page can point its own domain at 127.0.0.1 and then read
 * http://evil.example:4321 as "same origin". The browser still sends `Host: evil.example:4321`,
 * so without a secret we only answer requests addressed to a local host name.
 */
export function isLocalHostHeader(host: string | undefined): boolean {
  if (!host) return false;
  let name = host.trim().toLowerCase();
  if (name.startsWith('[')) name = name.slice(1, name.indexOf(']')); // [::1]:4321
  else name = name.replace(/:\d+$/, '');
  return name === 'localhost' || name.endsWith('.localhost') || isLoopback(name);
}
