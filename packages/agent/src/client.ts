import type { IncomingMessage } from 'node:http';
import type { ClientInfo, ClientKind } from './types.js';

type Rule = [RegExp, ClientKind, string];

// Order matters: specific tools first, generic "Mozilla" (every browser) last.
const UA_RULES: Rule[] = [
  [/PostmanRuntime/i, 'api-tool', 'Postman'],
  [/insomnia/i, 'api-tool', 'Insomnia'],
  [/Thunder Client/i, 'api-tool', 'Thunder Client'],
  [/HTTPie/i, 'api-tool', 'HTTPie'],
  [/^curl\//i, 'api-tool', 'curl'],
  [/^Wget/i, 'api-tool', 'wget'],
  [/okhttp/i, 'mobile-app', 'Android (OkHttp)'],
  [/Dart\//, 'mobile-app', 'Flutter (Dart)'],
  [/Expo|ReactNative|react-native/i, 'mobile-app', 'React Native'],
  [/Alamofire|CFNetwork/i, 'mobile-app', 'iOS app'],
  [/; wv\)/, 'mobile-app', 'Android WebView'],
  [/bot|crawler|spider|slurp|facebookexternalhit/i, 'bot', 'Bot'],
  [/^node$/, 'server', 'Node.js fetch'],
  [/node-fetch|undici|axios|got \(|python-requests|aiohttp|Go-http-client|Java\/|Apache-HttpClient/i, 'server', 'Server client'],
  [/Edg\//, 'browser', 'Edge'],
  [/OPR\//, 'browser', 'Opera'],
  [/Firefox\//, 'browser', 'Firefox'],
  [/Chrome\//, 'browser', 'Chrome'],
  [/Safari\//, 'browser', 'Safari'],
  [/Mozilla\//, 'browser', 'Browser'],
];

// Browsers never announce their framework, so the best signal is the dev-server port of the Origin.
const PORT_HINTS: Record<string, string> = {
  '4200': 'Angular (ng serve)',
  '3000': 'React / Next.js (dev)',
  '5173': 'Vite (React / Vue)',
  '8100': 'Ionic',
  '8080': 'Vue CLI / webpack (dev)',
  '19006': 'Expo web',
};

const cache = new Map<string, Rule | null>();

function matchUa(ua: string): Rule | null {
  let hit = cache.get(ua);
  if (hit === undefined) {
    hit = UA_RULES.find(([re]) => re.test(ua)) ?? null;
    if (cache.size >= 256) cache.clear(); // bounded
    cache.set(ua, hit);
  }
  return hit;
}

function header(req: IncomingMessage, name: string): string | undefined {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v)?.slice(0, 300);
}

export function classifyClient(req: IncomingMessage): ClientInfo {
  const ua = header(req, 'user-agent') ?? '';
  const origin = header(req, 'origin');
  const rule = ua ? matchUa(ua) : null;
  const info: ClientInfo = rule ? { kind: rule[1], name: rule[2] } : { kind: 'unknown', name: ua ? 'Other' : 'No User-Agent' };
  if (origin) info.origin = origin;

  // Capacitor / Ionic native shells use custom schemes.
  if (origin && /^(capacitor|ionic):\/\//i.test(origin)) {
    info.kind = 'mobile-app';
    info.name = 'Capacitor / Ionic app';
  }

  // Apps can label themselves explicitly: `x-client-app: angular-admin`.
  const declared = header(req, 'x-client-app');
  if (declared && /^[\w .@/-]{1,40}$/.test(declared)) {
    info.framework = declared;
  } else if (origin) {
    const port = /:(\d{2,5})$/.exec(origin)?.[1];
    const hint = port ? PORT_HINTS[port] : undefined;
    if (hint) info.framework = hint;
  }
  return info;
}
