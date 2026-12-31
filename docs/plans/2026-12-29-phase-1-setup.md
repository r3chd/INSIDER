# Phase 1: Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Without those skills, work through the tasks in order.

**Goal:** Replace the old code on `develop` with an empty but working app that is tested by CI and deployed online.

**Architecture:** Three npm workspaces. One Node process serves the built client and the Socket.IO connection. The only page shows whether it is connected, which proves the whole path works, from browser to hosted server.

**Tech Stack:** Node 26, TypeScript 6, React 19, Vite 8, Tailwind 4, Express 5, Socket.IO 4, Vitest 5, Playwright, ESLint 10, Prettier, GitHub Actions, Render.

**Spec:** `docs/design.md`, sections 5, 9, 10, 11 (phase 1), and 12 (hosting)

## Global Constraints

- Node **26** (current LTS). Vitest 5 does not support Node 25.
- TypeScript **6.0.x**, not 7. `typescript-eslint` requires `<6.1.0`.
- Node runs the server's `.ts` files directly, so there is no server build. This means relative imports end in `.ts`, and `enum`, `namespace`, and constructor parameter properties are not allowed (`erasableSyntaxOnly` enforces this).
- Workspaces are named `@game/shared`, `@game/server`, and `@game/client`, because the game has no name yet.
- No game rules, rooms, Zod schemas, or visual design in this phase. Each arrives with the phase that needs it.
- The person running the plan makes every commit, push, and PR. An agent stages the changes, suggests a message, and waits.
- No AI attribution in commits or PRs.

## Review Focus

1. The Socket.IO request fails: the page still loads and says "Connecting...", not "Connected". (Task 3)
2. WebSockets are blocked but polling works, or the reverse: a WebSocket-only client can connect to the server. (Task 2)
3. The host assigns its own port: the server listens on `PORT`. (Task 3, whose browser tests use a non-default port)
4. The client hasn't been built: `/health` still answers instead of the server crashing. (Task 2)
5. An unknown address returns 404 and the server keeps running. (Task 2)

## Pull requests

| PR | Branch | Tasks | Result |
|---|---|---|---|
| 1 | `feat/project-setup` | 1, 2 | The app runs locally. Two commits |
| 2 | `feat/ci` | 3 | Every PR is checked automatically |
| 3 | `feat/deploy` | 4 | The app is online |

Tasks 1 and 2 share a PR so `develop` never holds a version that doesn't run.

## Files

```
package.json  package-lock.json  .nvmrc  .gitignore  .prettierrc.json  .prettierignore
tsconfig.json          server, shared, and root config files
eslint.config.js  vitest.config.ts  playwright.config.ts  render.yaml
shared/   package.json  words.txt  src/index.ts  src/settings.ts
server/   package.json  src/app.ts  src/app.test.ts  src/index.ts
client/   package.json  tsconfig.json  vite.config.ts  index.html
          src/main.tsx  src/App.tsx  src/socket.ts  src/index.css
e2e/      connection.spec.ts
.github/workflows/ci.yml
```

---

### Task 1: Clear the old code

**Files:**
- Move: `public/assets/words.txt` to `shared/words.txt`
- Delete: `app/ components/ models/ tests/ utils/ public/ globals.css io.js server.js socket.js insiderDiagram.excalidraw INSIDER.md ROADMAP.md package.json package-lock.json`
- Modify: `README.md`, `AGENTS.md`, `.gitignore`

- [ ] **Step 1: Confirm the old version is safe on GitHub**

Run: `git ls-remote origin refs/tags/v1-legacy refs/heads/main`
Expected: both lines appear. If not, push them before continuing.

- [ ] **Step 2: Move the word list, then `git rm` everything in the delete list**

- [ ] **Step 3: Replace `.gitignore`** with entries for `node_modules/`, `dist/`, `test-results/`, `playwright-report/`, `.env`, and `.DS_Store`.

- [ ] **Step 4: Rewrite `README.md`** to say in a few lines what the project is, that it is being rewritten, that the old version is at tag `v1-legacy`, and to link `docs/design.md` and `AGENTS.md`.

- [ ] **Step 5: Update "Current state" in `AGENTS.md`** to say the old code has been cleared and is available at tag `v1-legacy`. Remove the mentions of `INSIDER.md` and `ROADMAP.md`.

- [ ] **Step 6: Verify**

Run: `git ls-files | grep -v '^docs/'`
Expected: exactly `.gitignore`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `shared/words.txt`.

- [ ] **Step 7: Commit:** `chore: clear old version ahead of rewrite`

---

### Task 2: Workspaces and the empty app

**Files:** everything under `shared/`, `server/`, and `client/` above, plus the root config files except `playwright.config.ts` and `render.yaml`. Modify `AGENTS.md`.

**Interfaces:**
- `shared/src/settings.ts`: `MIN_PLAYERS = 3` and `MAX_PLAYERS = 8`, re-exported from `src/index.ts`. The package's `exports` is `"./src/index.ts"`.
- `server/src/app.ts`: `createGameServer(): http.Server`. Has Express and Socket.IO attached and is not yet listening.
- `client/src/socket.ts`: `socket`, one Socket.IO client connected to the page's own address.
- Root scripts: `dev`, `build`, `start`, `test`, `test:e2e`, `typecheck`, `lint`, `format`.

- [ ] **Step 1: Switch to Node 26**

Put `26` in `.nvmrc`, then run `nvm install && node -v`.
Expected: `v26.x`.

- [ ] **Step 2: Create the workspace manifests and install**

All are `"private": true` and `"type": "module"`. The root has `"engines": { "node": "26.x" }` and workspaces in the order `shared`, `server`, `client`. Server and client each depend on `"@game/shared": "*"`.

| Where | Packages |
|---|---|
| server | `express` `socket.io` |
| client | `react` `react-dom` `socket.io-client` |
| root, dev | `typescript@~6.0` `vite` `@vitejs/plugin-react` `tailwindcss` `@tailwindcss/vite` `vitest@^5` `socket.io-client` `eslint` `@eslint/js` `typescript-eslint` `eslint-plugin-react-hooks` `prettier` `concurrently` `@types/node@^26` `@types/express` `@types/react` `@types/react-dom` |

Root scripts:

```json
"dev": "concurrently -k -n server,client \"node --watch server/src/index.ts\" \"vite client\"",
"build": "vite build client",
"start": "node server/src/index.ts",
"test": "vitest run",
"test:e2e": "playwright test",
"typecheck": "tsc -p . && tsc -p client",
"lint": "eslint . && prettier --check .",
"format": "prettier --write ."
```

- [ ] **Step 3: Add the config files**

Both tsconfigs set `strict`, `noEmit`, `noUncheckedIndexedAccess`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `skipLibCheck`, and `target: ESNext`. They differ here:

| | `tsconfig.json` | `client/tsconfig.json` |
|---|---|---|
| `module` | `NodeNext` | `ESNext`, with `moduleResolution: bundler` |
| `types` | `["node"]` | `["vite/client"]` |
| Other | | `jsx: react-jsx`, `lib: [ESNext, DOM, DOM.Iterable]` |
| `include` | `server/src`, `shared/src`, `e2e`, `*.config.ts`, `client/vite.config.ts` | `src` |

- `eslint.config.js`: the recommended sets from `@eslint/js`, `typescript-eslint`, and `eslint-plugin-react-hooks`, ignoring `**/dist`.
- `.prettierrc.json`: `{ "singleQuote": true, "printWidth": 100 }`. `.prettierignore`: `dist`, `package-lock.json`, and `*.md`.
- `vitest.config.ts`: `include: ['{shared,server}/src/**/*.test.ts']`, so Vitest never picks up browser tests.
- `client/vite.config.ts`: the React and Tailwind plugins, and a dev proxy from `/socket.io` to `http://localhost:3000` with `ws: true`.

- [ ] **Step 4: Write the failing tests in `server/src/app.test.ts`**

Before each test, call `createGameServer().listen(0)` and build `url` from the assigned port. Close the server after each test.

```ts
test('health check answers without a client build', async () => {
  const res = await fetch(`${url}/health`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

test('unknown address returns 404 and the server keeps running', async () => {
  expect((await fetch(`${url}/nope`)).status).toBe(404);
  expect((await fetch(`${url}/health`)).status).toBe(200);
});

test('accepts a WebSocket-only connection', async () => {
  const client = io(url, { transports: ['websocket'], reconnection: false });
  await new Promise<void>((resolve, reject) => {
    client.on('connect', resolve);
    client.on('connect_error', reject);
  });
  expect(client.connected).toBe(true);
  client.close();
});
```

- [ ] **Step 5: Run `npm test`.** Expected: FAIL, because `./app.ts` doesn't exist.

- [ ] **Step 6: Implement `createGameServer(): http.Server` in `server/src/app.ts`**

`GET /health` returns `{ ok: true }`. Everything else is served from `client/dist`, located relative to the source file with `fileURLToPath` so it works on Windows and from any folder. `server/src/index.ts` listens on `Number(process.env.PORT ?? 3000)` and logs the port.

- [ ] **Step 7: Run `npm test`.** Expected: 3 passed.

- [ ] **Step 8: Build the page**

`App.tsx` shows an `<h1>` reading `Party game`, the text `3 to 8 players` built from the shared constants, and an element with `role="status"` reading `Connected` or `Connecting...`. It follows the socket's `connect` and `disconnect` events and removes its listeners on unmount. `index.html` needs `lang="en"`, a title, and the mobile viewport tag. Use Tailwind for basic centring only, since the real design is phase 2.

- [ ] **Step 9: Verify by hand**

Run: `npm run dev`, then open `http://localhost:5173`.
Expected: "Connected". Stop only the server: it changes to "Connecting...". Restart it: "Connected" returns without a refresh.

Run: `npm run typecheck && npm run lint && npm run build && npm start`, then open `http://localhost:3000`.
Expected: no errors, and the same page.

- [ ] **Step 10: Update `AGENTS.md`** with a "Setup and commands" section: `nvm install`, `npm install`, and the root scripts. Add the `.ts` import and no-`enum` rules to "Architecture rules". Update "Current state".

- [ ] **Step 11: Commit:** `feat: add workspaces and connected empty app`. Then open PR 1.

---

### Task 3: Browser tests and CI

**Files:**
- Create: `playwright.config.ts`, `e2e/connection.spec.ts`, `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: root scripts and the page text from Task 2.
- Produces: CI checks named `check` and `e2e`, used by branch protection and Render.

- [ ] **Step 1: Add Playwright**

Install `@playwright/test` as a root dev dependency, then run `npx playwright install chromium`. In the config, `testDir` is `e2e`, the one project uses `devices['Pixel 7']` because the design is phone first, and `webServer` runs `npm run build && npm start` with `PORT` set to `3100` through its `env` option, waiting on `/health`.

- [ ] **Step 2: Write the tests**

```ts
test('page connects to the server', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Connected');
});

test('page still loads when the connection fails', async ({ page }) => {
  await page.route('**/socket.io/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Party game' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Connecting...');
});
```

- [ ] **Step 3: Run `npm run test:e2e`.** Expected: 2 passed. To prove the first test can fail, temporarily change the page's `Connected` text, see it fail, and change it back.

- [ ] **Step 4: Write `ci.yml`**

Runs on every pull request and on pushes to `develop` and `main`, with `permissions: contents: read`. Two jobs run in parallel on `ubuntu-latest`. Both use `actions/checkout@v7`, `actions/setup-node@v7` (`node-version-file: .nvmrc`, `cache: npm`), and `npm ci`.

| Job | Then runs |
|---|---|
| `check` | `npm run typecheck`, `npm run lint`, `npm test` |
| `e2e` | `npx playwright install --with-deps chromium`, `npm run test:e2e` |

- [ ] **Step 5: Commit:** `ci: check types, lint, and tests on every PR`. Open PR 2. Expected: `check` and `e2e` both pass on GitHub.

- [ ] **Step 6: Protect the branches (repository admin, on GitHub)**

For `develop`, require a PR, one approval, and the `check` and `e2e` checks. For `main`, require a PR and one approval. Its old code has no CI, so add the checks at launch. Make `develop` the default branch.

---

### Task 4: Put it online

**Files:**
- Create: `render.yaml`
- Modify: `docs/design.md`, `AGENTS.md`, `README.md`

**Hosting choice: Render.** It runs one long-lived Node process, supports WebSockets, and deploys from GitHub once CI passes. We start on its free plan, which sleeps after 15 minutes without traffic and takes about a minute to wake. That is fine for development but not for players, so we move to the smallest paid plan (`0.5c-512mb`) before release.

- [x] **Step 1: Choose the region closest to most players**

`singapore`, because most players will be in Oceania and Render has no region there. **It can't be changed later** without recreating the service.

- [ ] **Step 2: Write `render.yaml`**

One service with `type: web`, `runtime: node`, `name: party-game`, `plan: free`, `region: singapore`, `branch: develop`, `autoDeployTrigger: checksPass`, `healthCheckPath: /health`, `buildCommand: npm ci --include=dev && npm run build`, and `startCommand: npm start`. `--include=dev` is needed because Vite is a dev dependency.

- [ ] **Step 3: Update the docs**

In `docs/design.md`, replace the hosting item in section 12 with the decision and the paid-plan step, and add that step to phase 6. In `AGENTS.md`, note that merging to `develop` deploys, and that a deploy ends any game in progress.

- [ ] **Step 4: Commit:** `feat: deploy develop to Render`. Open and merge PR 3.

- [ ] **Step 5: Connect Render (account owner)**

In Render, create a Blueprint from this repository on the `develop` branch.
Expected: the deploy succeeds and `https://<service>.onrender.com/health` returns `{"ok":true}`.

- [ ] **Step 6: Check it on real devices**

Open the address on a laptop and on a phone using mobile data.
Expected: both show "Connected". In the laptop's developer tools, the Network tab shows a `/socket.io/` request with status `101`, which confirms a real WebSocket.

- [ ] **Step 7: Confirm automatic deploys** by adding the live address to `README.md` through a small PR. Expected: Render deploys after the merge, once CI passes.

---

## Done when

- Either of us can clone the repo, run `nvm install`, `npm install`, and `npm run dev`, and see "Connected".
- A PR with a failing test can't be merged into `develop`.
- The live address shows "Connected" on a phone.
