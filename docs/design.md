# Rewrite design

**Date:** 2026-12-29
**Status:** approved. Change it by PR when a decision changes.

Items marked **(proposed)** are starting points we expect to adjust after playtesting.

## 1. Why

We are rebuilding the game from scratch as our own take on Insider. The old version stays as a
reference. The reasons are a UI we don't like, code that doesn't meet our standards, and wanting
mechanics that set the game apart.

**Goals**
- A browser game you join from a link, like Skribbl.io: no install and no account.
- Reliable online play, including on phones and through dropped connections.
- A strong new visual identity.
- Code where adding a role or mechanic is a small, testable change.

**Non-goals for the first release**
- Accounts, a database, public matchmaking, or built-in voice chat.
- Joining as a spectator, or joining midway through a round.
- Running more than one server instance.

**This has failed if** a secret ever reaches a browser that shouldn't have it, or if refreshing the
page costs a player their seat.

## 2. Approaches considered

| Approach | Tradeoff |
|---|---|
| **React + Vite, Node + Socket.IO (chosen)** | Familiar and easy to host, but we write the room logic |
| Same client with Colyseus | Rooms and reconnection built in, but a framework to learn |
| Cloudflare Durable Objects | Scales well per room, but ties us to one platform |

Next.js is dropped because a live game gains little from server rendering.

## 3. How a round plays

3 to 8 players. Roles are Master, Insider, Commoner, and a Follower at 4 or more players.

1. **Setup:** roles are dealt privately and the Master is announced. The Master picks one of three
   words, or the server picks when time runs out. Only the Master and Insider see the word.
2. **Questions:** players take turns asking. The Master answers **Yes**, **No**, **Unsure**, or
   **That's it!** when the word has been guessed. That last button records the Guesser.
3. **Reveal:** everyone sees the word and whether it was found.
4. **Vote:** everyone votes on who the Insider is. The Master can't be voted for.
5. **Result:** the winner and all roles are shown. The host can play again or return to the lobby.
   The Master rotates each round.

**Winning**
- Word not found: **everyone loses**, and there is no vote. In the old version this didn't affect
  the winner, so an Insider could stay silent and win.
- Word found and the Insider is voted out: the citizens win.
- Word found and anyone else, or nobody, is voted out: the Insider's team wins.

**Tied votes:** the Guesser decides, unless they are one of the tied players, on the Insider's team,
or gone. In those cases the Master decides. If the decider runs out of time, the Insider's team wins
**(proposed)**. The screen must not explain why the Master was chosen, because that can reveal a role.

### Asking questions

Questions are typed in the app. Every game works this way by default, and it is all we build at first.

**Later: a call option.** Some groups will already be talking in separate software such as Discord. The
host will be able to say so in the lobby. The active player then asks out loud and presses
**I've asked** instead of typing, and the Master answers with the same buttons. The Tape records the
player and the answer, with no question text. The game never carries audio.

### Drawing yourself

Players draw their own picture after entering a name, before they reach the lobby.

- The canvas is 16 by 16 pixels in white, black, red, or empty. A grey head and shoulders behind it
  shows where a person could go. It is only a guide and is never part of the drawing.
- Drawing is optional and never holds up the game. Anyone who skips it gets the plain figure with their
  initial, and can draw later from the lobby.
- The browser remembers the last drawing for next time.
- The host can remove a drawing in the lobby **(proposed)**, which puts the plain figure back.

### Timers (proposed)

| Phase | Default |
|---|---|
| Setup | 20 seconds |
| Questions | 5 minutes total, host can choose 3, 5, or 8 |
| One player's turn to ask | 25 seconds, then it passes on |
| Reveal | 6 seconds |
| Vote | 60 seconds, ends early once everyone has voted |
| Tie-break | 20 seconds |

These are starting points to tune in playtests.

## 4. Our twist

**The Tape** is part of the first release. The server logs each turn, and the full log is shown
during the vote so players argue over evidence. It is the same list the question screen shows live.

The **Drift** (the word changes midway) and the **Decoy** (a player with a wrong word who thinks
they are the Insider) come after a playtest of the core game. Each gets its own short design.

**Doctored Tape** is a fuller change to the rules, [saved for later](designs/2027-01-02-doctored-tape.md).
The first release keeps the Insider rules in section 3.

## 5. Architecture

```
client/   React screens and components
server/   Socket.IO, rooms, timers, reconnection
shared/   rules, message types, settings
```

These are npm workspaces in one repository. In production, one Node process serves the built client
and the sockets from the same address.

**`shared/`** holds the rules as plain functions with no sockets, timers, or direct randomness:
- `applyAction(state, action, context)` returns the next state. The current time and a random
  function are passed in through `context`, so tests are predictable.
- `viewFor(state, playerId)` returns only what that player may see. **This is the only place secrets
  are filtered**, and the server never sends raw state.

**`server/`** owns rooms in a `Map`. For each message it identifies the player from their connection,
validates the message with Zod, calls `applyAction`, then sends every player a fresh view. It never
trusts a player ID or room code sent with a game action. The state holds the next deadline, and the
server keeps one timer per room that submits a timeout action.

**`client/`** renders the latest view and sends actions. It holds no game rules.

**Messages:** the client sends `createRoom`, `joinRoom`, `rejoin`, and `action`. The server sends
`view`, a complete snapshot, and rejects bad requests with an error code. Snapshots are small at 8
players, and they mean a reconnecting player just receives the current view. Each one includes the
server's time so countdowns are right even when a device clock is wrong.

## 6. Disconnects and reconnection

Adapted from `docs/legacy/2026-08-27-reconnection-state-recovery-design.md`.

- Each player gets a stable public ID and a private token. The token is kept in `localStorage`
  per room and is never sent to other players.
- A dropped player keeps their seat for **20 seconds** and shows as disconnected.
- After that they are removed. If they were the Master or Insider, or fewer than 3 players remain,
  the round ends and the room returns to the lobby. Otherwise their turn and vote are cleared.
- If the host is removed, another connected player becomes host.
- Empty rooms are deleted. A server restart or deploy ends all active games.

## 7. Safety limits (proposed)

The app is public, so names (20 characters) and questions (140) are capped, actions are rate-limited
per connection, and text is always rendered as plain text. A host can remove a player in the lobby.

A drawing is sent as exactly 256 characters, each one of four allowed values. The server rejects
anything else, and never accepts an image file.

## 8. Interface

**Look:** clean pixel art with CRT effects, and clean animations that support the gameplay.

Phase 2 turns this into a name, colours, type, and motion through mockups that both of us approve.
Fixed requirements: designed for phones first, usable by keyboard, readable contrast, never colour
alone to convey meaning, and reduced motion respected. CRT effects must not make text harder to read,
and flicker or movement in them turns off with reduced motion.

## 9. Testing

- **Vitest** for `shared/`: every win condition, tie case, and role count, using the old tests as a
  checklist. Secrecy tests check each role's view in each phase for things it must not contain.
- **Vitest** for the server: rejoin, the grace period, and rejected actions.
- **Playwright** with several browsers at once: one full round, and one refresh mid-round.

## 10. Git workflow

- `main` holds live releases, starting at launch. The old version is tagged `v1-legacy`.
- `develop` branches from `main`. The old code is cleared there in one commit, keeping the word list,
  `docs/`, `AGENTS.md`, and `CLAUDE.md`.
- `feat/*` and `fix/*` branches merge into `develop` by PR, with passing CI. Review by the other
  person is optional, so we can each work at our own pace. Nobody pushes directly to `main` or `develop`.

## 11. Build order

1. **Setup:** workspaces, TypeScript, CI, and an empty app deployed online.
2. **Design:** name, theme, mockups, and basic components.
3. **Rooms:** create, join by link, lobby, settings, and reconnect. Then drawing yourself, as its own PR,
   with the plain figures in place until it lands.
4. **Core game:** a full round with typed questions and the live question log.
5. **The Tape:** the log in the vote screen, then a playtest to choose the Drift or the Decoy.
   The call option can be added any time after this.
6. **Release:** polish, real-device testing, move to a paid Render plan, then merge `develop` into
   `main` and deploy from `main`.

Phases 2 and 3 can run in parallel. Each phase is split into small PRs.

## 12. Hosting

Render runs the game as one Node server in Singapore, its closest region to Oceania. The settings are
in `render.yaml`. The free plan sleeps after 15 idle minutes and takes about a minute to wake, so we
move to the smallest paid plan (`0.5c-512mb`) before release.

## 13. Still to settle

- **Name and detailed visual design:** in phase 2.
- **Word list:** the current list has only about 26 words. We need a few hundred before release.
