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
  /** Hands-on: something to run yourself, and exactly what you will see. */
  tryIt?: { code: string; file?: string; output: string; note?: string };
  /** Interview chapter: the one-liner to say. */
  say?: string;
  /** Two-column "this = that" map (e.g. restaurant → Node.js). */
  map?: Array<[string, string]>;
  /** "Why? → because" chain, so readers never have to ask why five times. */
  whys?: string[];
  /** Link into the live demo dashboard. */
  see?: { text: string; tab: 'overview' | 'loop' | 'routes' | 'security' };
}

export interface Term {
  term: string;
  /** The one-word (or two-word) answer. */
  word: string;
  meaning: string;
}

export interface Chapter {
  id: string;
  title: string;
  icon: string;
  intro: string;
  lessons: Lesson[];
  /** Glossary chapters show terms instead of lessons. */
  terms?: Term[];
  /** Quiz chapters show questions with a hidden answer. */
  quiz?: Array<{ q: string; a: string }>;
}

/** "Start here" paths at the top of /learn. Chapter ids to read, in order. */
export const PATHS = [
  {
    icon: 'users',
    title: 'Not a developer?',
    text: 'Understand what Node.js is and the words people use.',
    time: '10 min',
    chapters: ['computer', 'basics', 'versions', 'glossary'],
  },
  {
    icon: 'book',
    title: 'New to Node.js?',
    text: 'Read every chapter in order and try the hands-on boxes.',
    time: '30 min',
    chapters: ['computer', 'basics', 'npm', 'versions', 'event-loop', 'memory', 'request', 'five-whys'],
  },
  {
    icon: 'sparkles',
    title: 'Interview soon?',
    text: 'Common questions with one-line answers, then test yourself.',
    time: '15 min',
    chapters: ['interview', 'quiz'],
  },
];

export const CHAPTERS: Chapter[] = [
  {
    id: 'computer',
    title: 'Computer basics',
    icon: 'cpu',
    intro: 'The words you need before Node.js makes sense. Think of a computer as a restaurant.',
    lessons: [
      {
        id: 'cpu',
        q: 'What is a CPU?',
        a: 'The chip that does the actual work — every calculation, every line of code that runs.',
        analogy: 'The kitchen of the restaurant. Nothing gets cooked anywhere else.',
        points: [
          'Its speed is in GHz: billions of tiny steps per second.',
          'It only understands machine code — not JavaScript. That is why Node.js needs V8.',
        ],
      },
      {
        id: 'core',
        q: 'What is a core?',
        a: 'One independent worker inside the CPU. A 4-core CPU can do 4 things at exactly the same time.',
        analogy: 'The cooks in the kitchen. 4 cores = 4 cooks working side by side.',
        points: [
          'Laptops usually have 4–16 cores. Servers have 2 to 64 or more.',
          'Check yours: Task Manager → Performance → CPU → Cores. In Node.js: os.cpus().length',
        ],
        tryIt: {
          code: `node -e "console.log(require('os').cpus().length)"`,
          output: '8          ← the number of logical cores on your machine',
        },
      },
      {
        id: 'thread',
        q: 'What is a thread? And how is it different from a process?',
        a: 'A thread is one line of work that a core follows, step by step. A process is a running app — it has its own memory and can contain many threads.',
        analogy: 'The process is the restaurant. Each thread is one recipe being cooked inside it. Recipes in the same restaurant share the same fridge (memory).',
        points: [
          'A core runs one thread at a time and switches between threads very fast.',
          'Threads in one process share memory. Separate processes do not.',
        ],
      },
      {
        id: 'ram-disk',
        q: 'RAM vs disk?',
        a: 'RAM is fast, short-term memory that is cleared when the app stops. The disk (SSD) is slower, long-term storage that keeps files.',
        analogy: 'RAM is the counter where the cook works. The disk is the storeroom down the corridor.',
        points: [
          'Your running app\'s objects (the heap) live in RAM.',
          'Reading from disk is much slower than RAM — that is why a file read counts as I/O.',
        ],
        tryIt: {
          code: `node -e "console.log(process.memoryUsage())"`,
          output: `{
  rss: 40124416,        ← all RAM this process got from the OS (bytes)
  heapTotal: 4911104,
  heapUsed: 4250128,    ← RAM used by your objects
  external: 1554048,
  arrayBuffers: 10507
}`,
        },
      },
      {
        id: 'io',
        q: 'What does I/O mean?',
        a: 'Input/Output: any work outside the CPU and RAM — reading a file, a network call, a database query.',
        points: [
          'CPU work: calculations, loops, building JSON.',
          'I/O work: waiting for the disk, the network or the database.',
          'Most APIs spend most of their time on I/O — waiting.',
        ],
        why: 'Node.js is built for I/O: it waits without wasting the CPU, so one process can serve many users.',
      },
      {
        id: 'one-core',
        q: 'Why does Node.js run my JavaScript on only one core?',
        a: 'One thread is simple and safe: two parts of your code can never change the same data at the same moment. And because APIs mostly wait for I/O, one thread is usually enough.',
        analogy: 'One very fast waiter who never waits at the kitchen door can serve a whole restaurant.',
        points: [
          'Node.js itself still uses other threads: libuv helpers for files and crypto, and V8\'s garbage collector.',
          'On the dashboard, "CPU 100% (one core)" means your one JavaScript thread is fully busy.',
        ],
      },
      {
        id: 'all-cores',
        q: 'How do I use all my cores?',
        a: 'Run one copy of your app per core, or move heavy work to a worker thread.',
        code: {
          file: 'terminal',
          code: "# one copy of the app per core (PM2)\npm2 start server.js -i max\n\n// or: heavy work on a helper thread\nconst { Worker } = require('node:worker_threads');\nnew Worker('./heavy-task.js');",
        },
        points: [
          'Copies do not share memory — keep shared data in the database or Redis.',
          'Each copy has its own event loop and its own memory.',
        ],
      },
    ],
  },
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
        whys: [
          'Why does Node.js exist? → To run JavaScript on servers, not only in browsers.',
          'Why JavaScript on servers? → One language for the frontend and the backend.',
          'Why is it fast? → V8 turns JavaScript into machine code.',
          'Why can one process serve many users? → It never sits waiting for the database or network.',
          'Why does that matter? → Fewer servers, lower cost, faster APIs.',
        ],
        tryIt: {
          code: `node -v\nnode -e "console.log('Hello from Node.js')"`,
          output: 'v22.12.0              ← your Node.js version\nHello from Node.js    ← JavaScript ran without any browser',
        },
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
        id: 'v8',
        q: 'What is the V8 engine?',
        a: 'The part that turns your JavaScript into machine code the CPU can run. Google built it for Chrome; Node.js uses the same engine.',
        analogy: 'A live translator. It translates your code while it runs, and remembers the sentences you repeat so it can say them faster next time.',
        points: [
          'JIT ("just in time"): it compiles your code while the app is running.',
          'Code that runs often ("hot" code) gets optimised even more.',
          'It also manages memory: the heap and garbage collection.',
        ],
      },
      {
        id: 'inside',
        q: 'How does Node.js work inside — from start to end?',
        a: 'Seven steps, from typing the command to sending the answer.',
        steps: [
          'You run node server.js → the operating system starts a new process and gives it memory.',
          'Node.js starts V8 (to run JavaScript) and libuv (to talk to files and the network).',
          'V8 compiles your file and runs it top to bottom: imports, app setup, app.listen(3000).',
          'app.listen asks the operating system to open port 3000 and to tell Node when someone connects.',
          'The event loop starts and sleeps — using no CPU — until the operating system says "a request arrived".',
          'Your route runs on the JavaScript thread. It asks the database, and the loop goes back to serving others.',
          'The database answers → the operating system wakes the loop → your code continues after await → the response is sent.',
        ],
        see: { text: 'Watch it in the live demo', tab: 'loop' },
      },
      {
        id: 'process',
        q: 'What is a process? If I run two servers, do they share one event loop?',
        a: 'A process is one running copy of a program. Each one has its own memory, its own ID (PID) and its own event loop. Two servers = two processes = two separate event loops.',
        analogy: 'Two restaurants, each with its own waiter. If one waiter is stuck, the other restaurant keeps serving.',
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
        tryIt: {
          code: `node -e "console.log('My process ID:', process.pid)"`,
          output: 'My process ID: 14212',
          note: 'Run it again — you get a different number. Every run is a new process.',
        },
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
        tryIt: {
          code: 'mkdir demo\ncd demo\nnpm init -y\nnpm install spreadpulse',
          output: `added 1 package in 2s

demo/
├── node_modules/spreadpulse/   ← the downloaded package
├── package.json                ← "spreadpulse": "^0.2.0"
└── package-lock.json           ← the exact version installed`,
        },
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
    id: 'versions',
    title: 'Node.js versions — which one to use?',
    icon: 'layers',
    intro: 'What LTS means, which version to install today, and how to switch between versions. (Updated December 2026.)',
    lessons: [
      {
        id: 'version-numbers',
        q: 'What do the numbers in v26.3.1 mean?',
        a: 'major.minor.patch. The first number is the one that matters most.',
        map: [
          ['26 — major', 'Big changes. Can break old code. Upgrade carefully.'],
          ['3 — minor', 'New features. Your code keeps working.'],
          ['1 — patch', 'Bug and security fixes. Always safe to update.'],
        ],
        tryIt: { code: 'node -v', output: 'v26.3.1     ← major 26, minor 3, patch 1' },
      },
      {
        id: 'lts',
        q: 'What is LTS?',
        a: 'Long-Term Support: a Node.js version that gets bug and security fixes for about 2.5 years. It is the version companies trust in production.',
        map: [
          ['Current', 'The newest release. For trying new features — not for production.'],
          ['Active LTS', 'Fully supported. ✅ Use this.'],
          ['Maintenance LTS', 'Only important and security fixes. Fine, but plan to upgrade.'],
          ['End-of-life (EOL)', 'No more fixes, not even security. ❌ Upgrade now.'],
        ],
        whys: [
          'Why LTS? → It keeps getting bug and security fixes for years.',
          'Why not the newest version? → New releases can still change, and some packages are not ready yet.',
          'Why upgrade at all? → Old versions stop getting security fixes (end-of-life).',
          'Why were even numbers special? → Until Node.js 26, only even versions (20, 22, 24, 26) became LTS.',
          'Why is that changing? → From Node.js 27, every yearly release becomes LTS.',
        ],
      },
      {
        id: 'which-version',
        q: 'Which version should I use today?',
        a: 'Node.js 26 — the Active LTS — on your laptop, in CI and on the server.',
        map: [
          ['Node.js 26', '✅ Active LTS — use this (supported until April 2029)'],
          ['Node.js 24', '🟡 Maintenance LTS — security fixes until 30 April 2028'],
          ['Node.js 22', '🟠 Maintenance — ends 30 April 2027, upgrade soon'],
          ['Node.js 25, 20, 18', '❌ End-of-life — no security fixes, upgrade now'],
        ],
        points: [
          'Use the same major version for development, CI and production — "works on my machine" bugs disappear.',
          'Starting a new project? Always pick the Active LTS.',
          'Exact dates change: check nodejs.org → About → Previous Releases.',
        ],
      },
      {
        id: 'new-model',
        q: 'What changes from Node.js 27?',
        a: 'One big release per year: it comes out in April and becomes LTS in October.',
        points: [
          'No more "odd = short-lived, even = LTS" — every release becomes LTS.',
          'Node.js 27 is the first one: Current from April 2027, LTS from October 2027.',
          'Simple rule for you: install the newest LTS, upgrade once a year.',
        ],
      },
      {
        id: 'switch-version',
        q: 'How do I switch between Node.js versions?',
        a: 'Use a version manager: nvm-windows on Windows, nvm or fnm on macOS and Linux.',
        tryIt: {
          code: 'nvm install 26\nnvm use 26\nnode -v',
          output: 'Now using node v26.3.1\nv26.3.1',
          note: 'Pin the version for your team: put "26" in a file called .nvmrc, and add "engines": { "node": ">=26" } to package.json.',
        },
      },
    ],
  },
  {
    id: 'event-loop',
    title: 'How Node.js runs your code',
    icon: 'activity',
    intro: 'One thread, the event loop, and why "blocking" is the #1 cause of slow APIs.',
    lessons: [
      {
        id: 'restaurant',
        q: 'The whole of Node.js as one restaurant',
        a: 'Keep this picture in mind for the rest of this chapter. Every Node.js idea is one part of it.',
        map: [
          ['The restaurant', 'Your Node.js process'],
          ['The one waiter', 'The one JavaScript thread (the event loop)'],
          ['Tables / customers', 'Requests from users'],
          ['Order slip', 'A callback or a promise'],
          ['Kitchen cooks (4)', 'libuv thread pool — files, crypto, DNS'],
          ['Outside suppliers', 'The operating system — network, database'],
          ['"Order ready" bell', 'An event: "your data is ready"'],
          ['Waiter cooking himself', 'Blocking code'],
        ],
      },
      {
        id: 'single-thread',
        q: 'Node.js is "single-threaded". What does that mean?',
        a: 'Your JavaScript runs on one thread — only one piece of your code runs at any moment.',
        analogy: 'One waiter for the whole restaurant. He does one thing at a time — takes one order, carries one plate — but he is very fast and never stands still.',
        whys: [
          'Why only one thread? → It is simple and safe: two pieces of code never change the same data at once.',
          'Why is one enough? → APIs mostly wait for the database and network, not for the CPU.',
          'Why doesn\'t waiting slow it down? → The waiting is done by the kitchen (libuv and the OS), not by the waiter.',
          'Why can it still get slow? → If your code does heavy work, the waiter is busy and cannot serve anyone else.',
          'Why should I care? → One slow route can make every user slow.',
        ],
        points: [
          'Great for apps that mostly wait (database, files, network) — that is most APIs.',
          'Bad for heavy calculations — while one runs, everyone else waits.',
        ],
      },
      {
        id: 'event-loop',
        q: 'What is the event loop?',
        a: 'A loop that keeps asking "is anything ready?" — and then runs the code that was waiting for it.',
        analogy: 'The waiter walks round the restaurant again and again. At each table he takes the order, gives the slip to the kitchen, and moves on. When the "order ready" bell rings, he picks up the plate and serves it. He never stands at the kitchen door waiting.',
        steps: [
          'A request arrives → the waiter takes the order (your route starts).',
          'Your code asks the database → the slip goes to the kitchen.',
          'The waiter moves on to other tables (other requests).',
          'The database answers → the bell rings.',
          'On his next round, the waiter serves the answer (your code after await runs).',
        ],
        viz: true,
        why: 'One thread can serve thousands of users — as long as nobody holds the waiter.',
        see: { text: 'See event loop delay live', tab: 'loop' },
      },
      {
        id: 'blocking',
        q: 'Blocking vs non-blocking — what is the difference?',
        a: 'Blocking code makes the waiter stand still until it finishes. Non-blocking code hands the work off and keeps serving.',
        analogy: 'Blocking = the waiter goes into the kitchen and cooks a big meal himself for one table. Every other table waits — even the ones that only asked for water.',
        whys: [
          'Why is my API slow for everyone at once? → The event loop is blocked.',
          'Why is it blocked? → Some code runs for a long time without a break.',
          'Why does that stop other requests? → There is only one waiter.',
          'Why can\'t Node give that work to someone else? → It can, if you ask: async functions or worker threads.',
          'Why not automatically? → Most code is quick, and extra threads add cost and complexity.',
        ],
        code: {
          file: 'routes.js',
          code: "// ❌ Blocking: every user waits while the file is read\nconst data = fs.readFileSync('big.csv');\n\n// ✅ Non-blocking: other requests run meanwhile\nconst data = await fs.promises.readFile('big.csv');",
        },
        points: ['Avoid functions ending in "Sync" inside routes.', 'Huge loops, huge JSON and sync crypto block too.'],
        tryIt: {
          file: 'block.js',
          code: `const http = require('node:http');

http.createServer((req, res) => {
  if (req.url === '/slow') {
    const end = Date.now() + 5000;
    while (Date.now() < end) {}   // ❌ blocks for 5 seconds
  }
  res.end('done ' + req.url);
}).listen(3000, () => console.log('open http://localhost:3000'));`,
          output: `1. Run: node block.js
2. Open http://localhost:3000/slow in one browser tab
3. Quickly open http://localhost:3000 in another tab

→ The second tab ALSO waits about 5 seconds, even though "/" does nothing.
  One blocked request = every user waits.`,
          note: 'Fix it: make the handler async and replace the while loop with await new Promise((r) => setTimeout(r, 5000)). Now only /slow waits.',
        },
      },
      {
        id: 'thread-pool',
        q: 'If Node.js has one thread, who reads the files?',
        a: 'libuv keeps a small team of helper threads (4 by default). File reads, crypto and DNS run there. Network sockets are handled by the operating system.',
        analogy: 'The waiter never cooks. The kitchen has 4 cooks for files and crypto, and outside suppliers (the operating system) bring network and database answers.',
        points: ['Your JavaScript: 1 thread.', 'Helpers: 4 threads (UV_THREADPOOL_SIZE).', 'When a helper finishes, the result comes back to the event loop.'],
      },
      {
        id: 'await',
        q: 'Does "await" block the server?',
        a: 'No. await pauses only this one function. The event loop serves other requests while it waits.',
        analogy: 'The waiter writes "table 5 is waiting for soup" on his pad and goes to the next table. When the soup is ready, he comes back to table 5 and continues.',
        code: {
          file: 'routes.js',
          code: "app.get('/users', async (req, res) => {\n  const users = await db.query('SELECT * FROM users'); // waiter is free here\n  res.json(users);\n});",
        },
        why: 'await does the same job as a callback — it is just easier to read.',
      },
      {
        id: 'order',
        q: 'In what order does Node.js run things? (nextTick, promises, timers)',
        a: 'First all normal (sync) code. Then process.nextTick callbacks. Then promise callbacks. Timers like setTimeout wait for the next turn of the event loop.',
        analogy: 'Before walking to the next table, the waiter finishes his notes: first the urgent sticky notes (nextTick), then the promised follow-ups (promises). Alarm-clock jobs (setTimeout) wait for his next round.',
        tryIt: {
          file: 'order.js',
          code: `console.log('1. sync code');
setTimeout(() => console.log('4. setTimeout'), 0);
Promise.resolve().then(() => console.log('3. promise'));
process.nextTick(() => console.log('2. nextTick'));
console.log('1. sync code again');`,
          output: `1. sync code
1. sync code again
2. nextTick
3. promise
4. setTimeout`,
          note: 'setTimeout(…, 0) never runs "now". 0 means "when the loop next reaches the timers step".',
        },
        points: ['nextTick and promise callbacks are "microtasks": they run right after the current code, before the loop moves on.', 'setImmediate runs in the check step — after an I/O callback it always runs before setTimeout(0).'],
        why: 'A favourite interview question — and the reason a long chain of promises can also delay timers.',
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
  {
    id: 'interview',
    title: 'Interview questions',
    icon: 'sparkles',
    intro: 'The Node.js questions interviewers ask most — a short explanation, then the one line to say.',
    lessons: [
      {
        id: 'iq-what',
        q: 'What is Node.js?',
        a: 'A runtime that runs JavaScript on the server, using the V8 engine and an event loop for non-blocking I/O.',
        say: 'Node.js is a JavaScript runtime built on Chrome\'s V8 engine. It uses an event-driven, non-blocking I/O model, so one process can handle many connections.',
      },
      {
        id: 'iq-single',
        q: 'Is Node.js single-threaded?',
        a: 'Your JavaScript is. Node.js itself is not.',
        say: 'My JavaScript runs on one main thread, but Node uses more threads underneath — libuv\'s thread pool for files, crypto and DNS, and V8 threads for garbage collection.',
      },
      {
        id: 'iq-loop',
        q: 'Explain the event loop.',
        a: 'It runs callbacks in phases, again and again: timers → pending callbacks → poll (I/O) → check (setImmediate) → close callbacks.',
        say: 'The event loop lets one thread do non-blocking I/O: slow work is handed to the OS or libuv, and when it finishes, its callback is queued and run in the right phase.',
        see: { text: 'See the event loop live', tab: 'loop' },
      },
      {
        id: 'iq-order',
        q: 'process.nextTick vs setImmediate vs setTimeout(0)?',
        a: 'nextTick runs right after the current code, even before promises. setTimeout(0) runs in the timers phase. setImmediate runs in the check phase, after I/O.',
        say: 'nextTick first, then promise microtasks, then timers and setImmediate in their event loop phases. Inside an I/O callback, setImmediate always beats setTimeout(0).',
      },
      {
        id: 'iq-micro',
        q: 'Microtasks vs macrotasks?',
        a: 'Microtasks: promise callbacks, queueMicrotask (and Node\'s nextTick queue). Macrotasks: timers, I/O callbacks, setImmediate.',
        say: 'All microtasks run immediately after the current callback finishes, before the event loop moves to the next macrotask.',
      },
      {
        id: 'iq-libuv',
        q: 'What is libuv?',
        a: 'The C library under Node.js that provides the event loop, async I/O and the thread pool.',
        say: 'libuv gives Node its event loop and async I/O on every operating system, plus a default pool of 4 threads for work the OS can\'t do asynchronously.',
      },
      {
        id: 'iq-blocking',
        q: 'Blocking vs non-blocking code?',
        a: 'Blocking code holds the main thread until it finishes. Non-blocking code starts the work and gives the thread back.',
        say: 'Blocking calls like fs.readFileSync stop every other request; in servers I use the async versions so the event loop stays free.',
      },
      {
        id: 'iq-scale',
        q: 'How do you scale a Node.js app?',
        a: 'Use every core, then add more machines.',
        say: 'Run one process per CPU core with the cluster module or PM2, put a load balancer in front, keep state in Redis or a database, and move CPU-heavy work to worker threads or a queue.',
      },
      {
        id: 'iq-workers',
        q: 'cluster vs worker_threads vs child_process?',
        a: 'cluster: many copies of your server sharing one port. worker_threads: extra threads in the same process for CPU work. child_process: run another program or script.',
        say: 'cluster to scale HTTP across cores, worker_threads for CPU-heavy JavaScript, child_process to run external commands.',
      },
      {
        id: 'iq-streams',
        q: 'What are streams?',
        a: 'A way to handle data piece by piece instead of loading it all into memory.',
        code: { file: 'download.js', code: "// send a 2 GB file without loading it into RAM\nfs.createReadStream('big.zip').pipe(res);" },
        say: 'Streams process data in chunks — readable, writable, duplex and transform — so big files and responses use little memory.',
      },
      {
        id: 'iq-buffer',
        q: 'What is a Buffer?',
        a: 'Raw binary data (bytes) in memory — used for files, images and network packets.',
        say: 'A Buffer is a fixed-size chunk of raw bytes, stored outside the normal V8 heap, used whenever Node deals with binary data.',
      },
      {
        id: 'iq-emitter',
        q: 'What is EventEmitter?',
        a: 'The pattern behind most Node.js APIs: an object emits named events, and listeners react.',
        code: { file: 'events.js', code: "const { EventEmitter } = require('node:events');\nconst orders = new EventEmitter();\norders.on('placed', (id) => console.log('send email for', id));\norders.emit('placed', 42);" },
        say: 'EventEmitter lets objects publish named events with emit() and subscribe with on() or once() — servers, streams and sockets all use it.',
      },
      {
        id: 'iq-errors',
        q: 'How do you handle errors in async code?',
        a: 'Catch them where they happen, and keep a safety net for the rest.',
        say: 'try/catch around await, .catch() on promises, an error-handling middleware in Express, and process.on("unhandledRejection") to log anything I missed — never swallow errors silently.',
      },
      {
        id: 'iq-modules',
        q: 'CommonJS vs ES modules?',
        a: 'CommonJS: require / module.exports. ES modules: import / export, the JavaScript standard.',
        say: 'CommonJS loads modules synchronously with require; ES modules use static import/export and are the standard — enabled with .mjs files or "type": "module" in package.json.',
      },
      {
        id: 'iq-middleware',
        q: 'What is middleware in Express?',
        a: 'A function (req, res, next) that runs, in order, before your route.',
        say: 'Middleware runs in the order it is added — for logging, auth, body parsing, CORS — and calls next() to pass the request on, or sends a response to stop it.',
      },
      {
        id: 'iq-leak',
        q: 'How do you find a memory leak?',
        a: 'Watch the heap over time, then compare snapshots.',
        say: 'If heapUsed only goes up and never drops after garbage collection, I take two heap snapshots a few minutes apart and compare which objects keep growing.',
        see: { text: 'See a leak in the demo', tab: 'loop' },
      },
      {
        id: 'iq-blocked',
        q: 'How do you know the event loop is blocked?',
        a: 'Measure how late the loop is.',
        say: 'I measure event loop delay with perf_hooks.monitorEventLoopDelay — a tool like Spread Pulse shows it live and names the slow route.',
      },
      {
        id: 'iq-version',
        q: 'Which Node.js version do you use in production?',
        a: 'The Active LTS — today, Node.js 26.',
        say: 'I use the Active LTS release in production — currently Node.js 26 — and the same major version in development and CI. I avoid Current releases and upgrade before a version reaches end-of-life.',
      },
      {
        id: 'iq-npm-ci',
        q: 'npm install vs npm ci?',
        a: 'npm install may update the lock file. npm ci installs exactly what the lock file says.',
        say: 'npm ci deletes node_modules, installs the exact versions from package-lock.json and fails if they don\'t match package.json — so I use it in CI and production builds.',
      },
    ],
  },
  {
    id: 'quiz',
    title: 'Test yourself',
    icon: 'circle-check',
    intro: 'Answer in your head, then tap to check.',
    lessons: [],
    quiz: [
      { q: 'You run two Node.js servers on one PC. Server A is blocked. Does server B freeze too?', a: 'No. They are two processes with two separate event loops.' },
      { q: 'Does "await db.query()" block other requests?', a: 'No. It pauses only that function; the event loop serves others.' },
      { q: 'Which runs first: a promise .then() or setTimeout(…, 0)?', a: 'The promise. Microtasks run before the loop reaches the timers step.' },
      { q: 'Which runs first: process.nextTick or a promise .then()?', a: 'process.nextTick.' },
      { q: 'Why is fs.readFileSync bad inside a route?', a: 'It blocks the only JavaScript thread, so every request waits until the file is read.' },
      { q: 'Where do your objects and arrays live?', a: 'In the heap, in RAM. Garbage collection frees the ones nobody uses.' },
      { q: 'Memory goes up and up and never comes down. What is it probably?', a: 'A memory leak — something keeps references forever, like a cache with no limit.' },
      { q: 'Your server has 8 cores. How do you use all of them?', a: 'Run 8 processes (cluster or PM2 -i max), or use worker threads for CPU-heavy work.' },
      { q: 'What is inside node_modules/.bin?', a: 'The command-line tools of your packages, like ng, tsc or spreadpulse.' },
      { q: 'Which file makes every computer install the exact same versions?', a: 'package-lock.json.' },
    ],
  },
  {
    id: 'glossary',
    title: 'Quick glossary — one-word answers',
    icon: 'book',
    intro: 'Every term from this page in one word, then one simple line.',
    lessons: [],
    terms: [
      { term: 'CPU', word: 'The brain', meaning: 'The chip that runs every instruction.' },
      { term: 'Core', word: 'One worker', meaning: 'A part of the CPU that can run one thing at a time.' },
      { term: 'Thread', word: 'One line of work', meaning: 'Steps a core follows one after another.' },
      { term: 'Process', word: 'A running app', meaning: 'Has its own memory, ID and event loop.' },
      { term: 'RAM', word: 'Short-term memory', meaning: 'Fast, and cleared when the app stops.' },
      { term: 'Disk', word: 'Storeroom', meaning: 'Slow, long-term storage for files.' },
      { term: 'I/O', word: 'Waiting work', meaning: 'Disk, network or database — outside the CPU.' },
      { term: 'Node.js', word: 'JavaScript runtime', meaning: 'Runs JavaScript outside the browser.' },
      { term: 'V8', word: 'The JS engine', meaning: 'Turns JavaScript into machine code.' },
      { term: 'JIT', word: 'Live compiling', meaning: 'Compiles code while it is running.' },
      { term: 'libuv', word: 'The I/O helper', meaning: 'Talks to files and the network for Node.' },
      { term: 'Thread pool', word: 'Helper team', meaning: '4 background threads for files, crypto and DNS.' },
      { term: 'Event loop', word: 'The waiter', meaning: 'Runs the next ready piece of your code.' },
      { term: 'Callback', word: '"Call me back"', meaning: 'A function that runs when the work is done.' },
      { term: 'Promise', word: 'An IOU', meaning: 'A value that will arrive later.' },
      { term: 'async / await', word: 'Wait, don\'t block', meaning: 'Pauses one function, never the server.' },
      { term: 'Blocking', word: 'Holding the waiter', meaning: 'Code that stops everything else from running.' },
      { term: 'Heap', word: 'Object storage', meaning: 'Where your objects, arrays and strings live.' },
      { term: 'Garbage collection', word: 'The cleaner', meaning: 'Frees memory nobody uses anymore.' },
      { term: 'Memory leak', word: 'Never cleaned', meaning: 'Memory that keeps growing until a crash.' },
      { term: 'Port', word: 'Door number', meaning: 'Where a server waits for connections.' },
      { term: 'LTS', word: 'Long support', meaning: 'A version that gets fixes for about 2.5 years.' },
      { term: 'Current release', word: 'Newest', meaning: 'Latest features, short support — not for production.' },
      { term: 'EOL', word: 'No more fixes', meaning: 'End-of-life: upgrade to a supported version.' },
      { term: 'nvm', word: 'Version switcher', meaning: 'Installs and switches Node.js versions.' },
      { term: 'npm', word: 'Package store', meaning: 'Downloads free code packages for you.' },
      { term: 'node_modules', word: 'Downloaded packages', meaning: 'The code your project depends on.' },
      { term: 'package-lock.json', word: 'Exact receipt', meaning: 'The exact versions that were installed.' },
      { term: 'Middleware', word: 'Checkpoint', meaning: 'Runs before your route on every request.' },
      { term: 'Worker thread', word: 'Extra helper', meaning: 'Runs heavy JavaScript off the main thread.' },
      { term: 'Cluster / PM2 -i max', word: 'One copy per core', meaning: 'Uses all cores by running many processes.' },
      { term: 'TTFB', word: 'First-answer time', meaning: 'Time until the server starts replying.' },
      { term: 'Latency', word: 'Waiting time', meaning: 'How long one request takes.' },
      { term: 'p95', word: 'Almost-worst time', meaning: '95% of requests are faster than this.' },
      { term: 'Throughput', word: 'Requests per second', meaning: 'How much work the server finishes.' },
      { term: 'N+1 query', word: 'Query in a loop', meaning: 'One query per row instead of one for all.' },
    ],
  },
];

export const LESSON_COUNT = CHAPTERS.reduce((n, c) => n + c.lessons.length, 0);
export const TERM_COUNT = CHAPTERS.reduce((n, c) => n + (c.terms?.length ?? 0), 0);
