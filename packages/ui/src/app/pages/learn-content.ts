/**
 * "Learn Node.js" — from zero, in simple English.
 * Rule: one question per lesson, a 1–2 line answer, then only what helps (points, a picture, a tiny code sample).
 */

export interface Lesson {
  id: string;
  q: string;
  a: string;
  analogy?: string;
  points?: string[];
  steps?: string[];
  diagram?: string;
  code?: { file: string; code: string };
  fix?: string;
  why?: string;
  /** Show the animated event loop explainer. */
  viz?: boolean;
  /** Link into the live demo dashboard. */
  see?: { text: string; tab: 'overview' | 'loop' | 'routes' | 'security' };
}

export interface Chapter {
  id: string;
  title: string;
  icon: string;
  intro: string;
  lessons: Lesson[];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'basics',
    title: 'Node.js basics',
    icon: 'server',
    intro: 'What Node.js is, and what really happens when you start a server.',
    lessons: [
      {
        id: 'what-is-node',
        q: 'What is Node.js?',
        a: 'A program that runs JavaScript outside the browser — on your laptop or on a server.',
        points: [
          'V8 (the engine from Chrome) runs your JavaScript.',
          'libuv (a helper library) talks to files, the network and timers.',
          'Built-in modules like fs, http and crypto come ready to use.',
        ],
        diagram: `your code  (server.js)
     │
  Node.js ─┬─ V8      → runs your JavaScript
           └─ libuv   → files, network, timers
     │
  Windows / Linux / macOS`,
        why: 'You use one language — JavaScript — for the Angular frontend and the API backend.',
      },
      {
        id: 'run',
        q: 'What happens when I run "node server.js"?',
        a: 'Node starts a new process, runs your file from top to bottom once, then waits for events (requests, timers) for as long as something is listening.',
        points: [
          'Top-level code runs once: imports, app setup.',
          'app.listen(3000) keeps the process alive.',
          'Every incoming request runs your route function.',
        ],
        code: { file: 'terminal', code: 'node server.js\nAPI running on port 3000    ← the process stays alive' },
        why: 'If there is nothing to wait for (no server, no timer), the process simply ends.',
      },
      {
        id: 'process',
        q: 'What is a process? If I run two servers, do they share one event loop?',
        a: 'A process is one running copy of a program. Each one has its own memory, its own ID (PID) and its own event loop. Two servers = two processes = two separate event loops.',
        diagram: `Your computer (Node.js installed once)
│
├── Process 1   app-a/server   own event loop · own memory · port 3000
└── Process 2   app-b/server   own event loop · own memory · port 3001`,
        points: [
          'If server A is busy, server B keeps answering.',
          'They only share the computer\'s CPU and RAM.',
          'Your Angular app runs in the browser — not in these processes.',
        ],
        code: { file: 'server-b.js', code: "// each server gets its own Spread Pulse dashboard\napp.use(spreadPulse({ port: 4322 }));" },
      },
      {
        id: 'port',
        q: 'What is a port?',
        a: 'A door number on a computer. A server process "listens" at one door, like 3000.',
        points: [
          'http://localhost:3000 = door 3000 on this computer.',
          'Two processes cannot use the same door → error EADDRINUSE.',
          'The Spread Pulse dashboard uses door 4321.',
        ],
      },
    ],
  },
  {
    id: 'npm',
    title: 'npm and node_modules',
    icon: 'package',
    intro: 'Where packages come from, and what all those folders are.',
    lessons: [
      {
        id: 'what-is-npm',
        q: 'What is npm?',
        a: 'Three things with one name: an online store of free packages (the registry), the website npmjs.com, and the npm command you type.',
        points: ['Millions of packages: express, pg, spreadpulse…', 'npm is installed together with Node.js.'],
      },
      {
        id: 'npm-install',
        q: 'What does "npm install spreadpulse" actually do?',
        a: 'It downloads the package and saves it inside your project.',
        steps: [
          'Asks the registry for the latest version.',
          'Downloads a .tgz file (a zipped folder).',
          'Unzips it into node_modules/spreadpulse.',
          'Also downloads the packages it needs (Spread Pulse needs none).',
          'Adds it to package.json and writes exact versions into package-lock.json.',
        ],
        code: { file: 'terminal', code: 'npm install spreadpulse\nadded 1 package in 2s' },
        why: '"added 1 package" means zero dependencies. Installing Express adds about 60.',
      },
      {
        id: 'lock',
        q: 'package.json vs package-lock.json?',
        a: 'package.json is your shopping list. package-lock.json is the exact bill — every version that was really installed.',
        points: [
          '"express": "^5.0.0" means "version 5, any newer 5.x is fine".',
          'The lock file makes every computer install exactly the same versions.',
          'Commit both to Git. Never edit the lock file by hand.',
        ],
      },
      {
        id: 'node-modules',
        q: 'What is inside node_modules?',
        a: 'One folder for every installed package — the real code your app uses.',
        diagram: `node_modules/
├── express/
│   ├── package.json   ← name, version, which file to load
│   ├── lib/           ← the code
│   └── README.md
├── .bin/              ← commands like ng, tsc, spreadpulse
└── …hundreds more     ← packages needed by your packages`,
        points: [
          'It gets big because packages need packages, which need more packages.',
          'Never commit it to Git — npm install rebuilds it.',
          'You can delete it any time and run npm install again.',
        ],
      },
      {
        id: 'dev-deps',
        q: 'dependencies vs devDependencies?',
        a: 'dependencies are needed to run the app. devDependencies are only needed to build or test it.',
        points: [
          'express, pg → dependencies',
          'typescript, @angular/cli, jest → devDependencies',
          'On a server, npm install --omit=dev skips the dev tools.',
        ],
      },
      {
        id: 'npx',
        q: 'What is npx?',
        a: 'It runs a package\'s command without installing it permanently.',
        code: { file: 'terminal', code: 'npx spreadpulse init    # download, run, done' },
        why: 'Perfect for one-time setup commands.',
      },
      {
        id: 'require-import',
        q: 'require or import?',
        a: 'Two ways to load code. require is the older CommonJS style; import is the newer standard (ES modules).',
        code: { file: 'server.js', code: "// CommonJS\nconst express = require('express');\n\n// ES modules\nimport express from 'express';" },
        points: ['"type": "module" in package.json → your .js files use import.', 'Spread Pulse works with both.'],
      },
    ],
  },
  {
    id: 'event-loop',
    title: 'How Node.js runs your code',
    icon: 'cpu',
    intro: 'One thread, the event loop, and why "blocking" is the #1 cause of slow APIs.',
    lessons: [
      {
        id: 'single-thread',
        q: 'Node.js is "single-threaded". What does that mean?',
        a: 'Your JavaScript runs on one thread — only one piece of your code runs at any moment.',
        points: [
          'Great for apps that mostly wait (database, files, network) — that is most APIs.',
          'Bad for heavy calculations — while one runs, everyone else waits.',
        ],
      },
      {
        id: 'event-loop',
        q: 'What is the event loop?',
        a: 'A loop that keeps asking "is anything ready?" — and then runs the code that was waiting for it.',
        analogy: 'A restaurant with one waiter. He takes your order, gives it to the kitchen, and serves other tables while it cooks. He never stands at the kitchen door waiting.',
        viz: true,
        why: 'One thread can serve thousands of users — as long as nobody holds the waiter.',
        see: { text: 'See event loop delay live', tab: 'loop' },
      },
      {
        id: 'blocking',
        q: 'Blocking vs non-blocking — what is the difference?',
        a: 'Blocking code makes the waiter stand still until it finishes. Non-blocking code hands the work off and keeps serving.',
        code: {
          file: 'routes.js',
          code: "// ❌ Blocking: every user waits while the file is read\nconst data = fs.readFileSync('big.csv');\n\n// ✅ Non-blocking: other requests run meanwhile\nconst data = await fs.promises.readFile('big.csv');",
        },
        points: ['Avoid functions ending in "Sync" inside routes.', 'Huge loops, huge JSON and sync crypto block too.'],
      },
      {
        id: 'thread-pool',
        q: 'If Node.js has one thread, who reads the files?',
        a: 'libuv keeps a small team of helper threads (4 by default). File reads, crypto and DNS run there. Network sockets are handled by the operating system.',
        points: ['Your JavaScript: 1 thread.', 'Helpers: 4 threads (UV_THREADPOOL_SIZE).', 'When a helper finishes, the result comes back to the event loop.'],
      },
      {
        id: 'await',
        q: 'Does "await" block the server?',
        a: 'No. await pauses only this one function. The event loop serves other requests while it waits.',
        code: {
          file: 'routes.js',
          code: "app.get('/users', async (req, res) => {\n  const users = await db.query('SELECT * FROM users'); // waiter is free here\n  res.json(users);\n});",
        },
        why: 'await does the same job as a callback — it is just easier to read.',
      },
      {
        id: 'what-blocks',
        q: 'What usually blocks the event loop?',
        a: 'Any JavaScript that runs for a long time without a break.',
        points: [
          'Loops over thousands of items',
          'JSON.parse / JSON.stringify of very large data',
          'fs.readFileSync, crypto.pbkdf2Sync, bcrypt.hashSync',
          'Complex regular expressions on long text',
        ],
        fix: 'Do the work in smaller pieces, use the async version, or move it to a worker thread (node:worker_threads).',
        see: { text: 'Block the loop in the demo', tab: 'loop' },
      },
    ],
  },
  {
    id: 'memory',
    title: 'Memory',
    icon: 'memory',
    intro: 'Where your data lives, how it gets cleaned, and how leaks happen.',
    lessons: [
      {
        id: 'heap',
        q: 'Where does my data live?',
        a: 'Small, short-lived values go on the stack. Objects, arrays and strings live in the heap — a big memory area that V8 manages.',
        points: ['heapUsed = memory your objects use right now.', 'RSS = all memory the process got from the operating system.'],
      },
      {
        id: 'gc',
        q: 'What is garbage collection?',
        a: 'V8 regularly finds objects nobody uses anymore and frees them. While it cleans, your code pauses for a few milliseconds.',
        why: 'That is the saw-tooth shape you see in a healthy memory chart.',
        see: { text: 'See the memory chart', tab: 'loop' },
      },
      {
        id: 'leak',
        q: 'How does a memory leak happen?',
        a: 'Something keeps holding on to data forever, so garbage collection can never free it.',
        code: {
          file: 'users.js',
          code: "const cache = {};\napp.get('/user/:id', async (req, res) => {\n  cache[req.params.id] = await loadUser(req.params.id); // ❌ grows forever\n  res.json(cache[req.params.id]);\n});",
        },
        points: ['Caches and arrays with no size limit', 'Event listeners added on every request', 'Timers that are never cleared'],
        fix: 'Give every cache a maximum size (or an expiry time), and remove listeners when you are done.',
      },
    ],
  },
  {
    id: 'request',
    title: 'One request, start to end',
    icon: 'route',
    intro: 'Follow a single API call from your Angular app to the database and back.',
    lessons: [
      {
        id: 'journey',
        q: 'What happens in one API call?',
        a: 'The request passes through each middleware in order, reaches your route, waits for the database, and the answer goes back.',
        diagram: `Angular app ──HTTP──▶ Node.js process (port 3000)
                      ├─ middleware  (cors, json, spreadPulse)
                      ├─ your route
                      ├─ database query  ⏳
                      └─ res.json(…) ──▶ back to Angular`,
      },
      {
        id: 'middleware',
        q: 'What is middleware?',
        a: 'A function that runs before your route. It can read or change the request, then calls next() to pass it on.',
        code: { file: 'server.js', code: "app.use((req, res, next) => {\n  console.log(req.method, req.url);\n  next(); // go to the next step\n});" },
        why: 'Spread Pulse is a middleware — that is why it goes first, before your routes.',
      },
      {
        id: 'ttfb',
        q: 'What is TTFB?',
        a: 'Time To First Byte: how long your server took before it started sending the answer. Spread Pulse splits it into "your code" and "database".',
        see: { text: 'See the split live', tab: 'overview' },
      },
      {
        id: 'db-slow',
        q: 'Why is the database usually the slowest part?',
        a: 'Every query is a trip over the network, and some queries make the database do much more work than needed.',
        points: [
          'Missing index → the database reads the whole table.',
          'N+1 → one query per row instead of one query for all rows.',
          'Queries run one after another when they could run together.',
        ],
        see: { text: 'See slow routes & queries', tab: 'routes' },
      },
    ],
  },
  {
    id: 'five-whys',
    title: '5 whys: find the real cause',
    icon: 'help',
    intro: 'Keep asking "why?" until you reach something you can fix. Two real examples.',
    lessons: [
      {
        id: 'why-slow',
        q: '"The orders page is slow"',
        a: 'Don\'t stop at the first answer.',
        steps: [
          'Why is it slow? → Response time is 900 ms.',
          'Why 900 ms? → 95% of it is database time.',
          'Why so much database time? → 21 queries for one page.',
          'Why 21 queries? → One query per order, inside a loop (N+1).',
          'Why a loop? → The code loads items order by order.',
        ],
        fix: 'Load all items in one query: SELECT * FROM items WHERE order_id = ANY($1).',
        see: { text: 'Try "Run a slow query" in the demo', tab: 'routes' },
      },
      {
        id: 'why-freeze',
        q: '"The server freezes for everyone"',
        a: 'When all users are slow at the same moment, suspect the event loop.',
        steps: [
          'Why does it freeze? → Event loop delay jumped to 2 seconds.',
          'Why? → One request ran 2 seconds of pure JavaScript.',
          'Why? → /api/report builds a huge JSON in memory.',
          'Why so huge? → It loads all 500,000 rows.',
          'Why all rows? → No pagination and no streaming.',
        ],
        fix: 'Paginate (LIMIT / OFFSET), stream the response, or move the work to a worker thread.',
        see: { text: 'Try "Block the event loop" in the demo', tab: 'loop' },
      },
    ],
  },
];

export const LESSON_COUNT = CHAPTERS.reduce((n, c) => n + c.lessons.length, 0);
