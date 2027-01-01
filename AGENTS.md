# AGENTS.md

Shared instructions for anyone, human or AI agent, working in this repository.

## What this is

A real-time multiplayer browser game: our own take on the party game Insider. Players join a room
by link, ask questions to find a secret word, then vote on who secretly knew it all along.

**We are rewriting it from scratch on `develop`.** Read [`docs/design.md`](docs/design.md) before
making changes. It holds the rules, architecture, and build order. Then read
[`docs/handoff.md`](docs/handoff.md) for where things stand and what comes next.

## Current state

The app is an empty page that shows whether it is connected to the server. There are no rooms or game
rules yet. The old Next.js version is at the tag `v1-legacy`. Use it for reference only: don't copy its
structure. `shared/words.txt` is the word list carried over from it.

Update this section as new features land.

## Setup and commands

You need Node 26. With nvm, run `nvm install` (then `nvm use` in each new terminal). Then run
`npm install`.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the server and client, and reloads on changes. Open `http://localhost:5173` |
| `npm test` | Unit and server tests |
| `npm run test:e2e` | Browser tests, on port 3100. Run `npx playwright install chromium` once first |
| `npm run typecheck` | Type checks everything |
| `npm run lint` | ESLint, plus a formatting check |
| `npm run format` | Fixes formatting |
| `npm run build` | Builds the client |
| `npm start` | Serves the built client and the game on port 3000, or on `PORT` if set |

## Where documents go

| Path | Contents |
|---|---|
| `docs/design.md` | The approved design. Update it when a decision changes |
| `docs/handoff.md` | Where things stand now, and what the next phase needs to know |
| `docs/journey.md` | The project's story in words and pictures. Images go in `docs/journey/` |
| `docs/plans/` | Implementation plans, named `YYYY-MM-DD-<topic>.md` |
| `docs/designs/` | Designs for later features, named `YYYY-MM-DD-<topic>.md` |
| `docs/legacy/` | Designs and plans for the old version. Reference only |

Don't put shared documents in folders named after a particular tool.

**At the end of every phase**, before starting the next:

1. Add a section to `docs/journey.md`: screenshots of what changed, and the software and interface
   decisions with their reasons. Take screenshots as you go, because old screens are hard to recover.
2. Rewrite `docs/handoff.md` for the next phase, so it can start in a new session.

## Architecture rules

The stack is TypeScript, React + Vite, Tailwind, Node + Socket.IO, Zod, Vitest, and Playwright.

- `shared/` holds the game rules as pure functions: no sockets, timers, or direct randomness.
- `server/` owns rooms, timers, and connections. It decides everything.
- `client/` renders the view it receives and sends actions. It holds no game rules.
- **Never send raw game state to a client.** Secrets are filtered only in `viewFor`.
- Identify players from their connection, never from an ID or room code sent with a game action.
- Validate every incoming message with Zod.
- Node runs the server's TypeScript directly, with no build step. End relative imports in `.ts`, and
  don't use `enum`, `namespace`, or constructor parameter properties.

## Git workflow

- `main`: live releases, starting at launch. Don't target it with PRs before then.
- `develop`: the rewrite, and the default branch. It must always run. Merging to it deploys to Render
  once CI passes (see `render.yaml`), and **a deploy ends any game in progress**.
- `feat/<topic>` and `fix/<topic>`: branch from `develop` and merge back by PR.
- Every PR needs passing CI. Review by the other person is welcome but not required, so neither of us
  blocks the other. Don't push directly to `main` or `develop`.
- Keep each PR to one logical change, with tests for any change to the rules.
