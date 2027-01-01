# AGENTS.md

Shared instructions for anyone, human or AI agent, working in this repository.

## What this is

A real-time multiplayer browser game: our own take on the party game Insider. Players join a room
by link, ask questions to find a secret word, then vote on who secretly knew it all along.

**We are rewriting it from scratch on `develop`.** Read [`docs/design.md`](docs/design.md) before
making changes. It holds the rules, architecture, and build order.

## Current state

The rewrite's code does not exist yet. The Next.js code in this branch, along with `README.md`,
`INSIDER.md`, and `ROADMAP.md`, belongs to the old version and will be cleared. Use it for reference
only: don't extend it or copy its structure. It also stays available on `main` until launch.

Update this section, and add the setup and test commands, as the new code lands.

## Where documents go

| Path | Contents |
|---|---|
| `docs/design.md` | The approved design. Update it when a decision changes |
| `docs/plans/` | Implementation plans, named `YYYY-MM-DD-<topic>.md` |
| `docs/designs/` | Designs for later features, named `YYYY-MM-DD-<topic>.md` |
| `docs/legacy/` | Designs and plans for the old version. Reference only |

Don't put shared documents in folders named after a particular tool.

## Architecture rules

The stack is TypeScript, React + Vite, Tailwind, Node + Socket.IO, Zod, Vitest, and Playwright.

- `shared/` holds the game rules as pure functions: no sockets, timers, or direct randomness.
- `server/` owns rooms, timers, and connections. It decides everything.
- `client/` renders the view it receives and sends actions. It holds no game rules.
- **Never send raw game state to a client.** Secrets are filtered only in `viewFor`.
- Identify players from their connection, never from an ID or room code sent with a game action.
- Validate every incoming message with Zod.

## Git workflow

- `main`: the old version until launch, then live releases.
- `develop`: the rewrite. It must always run.
- `feat/<topic>` and `fix/<topic>`: branch from `develop` and merge back by PR.
- Every PR needs a review from the other person and passing CI. Don't push directly to `main` or
  `develop`.
- Keep each PR to one logical change, with tests for any change to the rules.
