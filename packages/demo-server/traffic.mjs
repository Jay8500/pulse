// Sends a steady mix of requests to the demo app so the dashboard charts move.
//   npm run traffic            (Ctrl+C to stop)
const BASE = process.env.DEMO_URL ?? 'http://127.0.0.1:3000';

const CLIENTS = [
  { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36', origin: 'http://localhost:4200' },
  { 'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', origin: 'http://localhost:5173' },
  { 'user-agent': 'PostmanRuntime/7.43.0' },
  { 'user-agent': 'okhttp/4.12.0' },
  { 'user-agent': 'Dart/3.5 (dart:io)' },
  { 'user-agent': 'curl/8.9.1' },
];

// [path, weight]
const MIX = [
  ['/api/fast', 40],
  ['/api/users/7', 20],
  ['/api/users/1093', 10],
  ['/api/parallel', 10],
  ['/api/n-plus-one', 6],
  ['/api/slow-sql?ms=180', 5],
  ['/api/block?ms=120', 3],
  ['/api/limited', 4],
  ['/api/error', 2],
];
const total = MIX.reduce((s, [, w]) => s + w, 0);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function pickPath() {
  let r = Math.random() * total;
  for (const [path, w] of MIX) if ((r -= w) < 0) return path;
  return MIX[0][0];
}

let sent = 0;
let failed = 0;
setInterval(async () => {
  const path = pickPath();
  try {
    await fetch(BASE + path, { headers: pick(CLIENTS) });
    sent++;
  } catch {
    failed++;
  }
}, 150);

setInterval(() => process.stdout.write(`\rsent ${sent}  failed ${failed}  → ${BASE}   `), 1000);
console.log(`Sending traffic to ${BASE} (Ctrl+C to stop)`);
