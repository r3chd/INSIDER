# Reconnection & state recovery

**Date:** 2026-08-27
**Status:** approved, ready for implementation planning
**Follows:** ROADMAP §7 (NFR-3, NFR-4) · builds on ROADMAP §8 (action authorization, done) and
the 2026-07-30 disconnect-handling design (roster / round-machinery reaction to a departure)

## Problem

Two related gaps, both named explicitly in `INSIDER.md`:

- **NFR-3 Consistency** — a refreshing or late-joining client should recover the current
  room/game state rather than landing in a blank/limbo view.
- **NFR-4 Resilience** — reconnection support; a single disconnect must not crash the room.

Today `Player`'s identity *is* `socket.id`. A page reload gets a brand-new Socket.IO connection
with a brand-new `socket.id`, so a refresh doesn't reconnect a player — it makes them a stranger
to the room. And a disconnect is handled immediately and irreversibly: `server.js`'s `disconnect`
handler calls `gameManager.removePlayer` synchronously, and if the leaver held a critical role or
the roster drops below `MIN_PLAYERS`, the round is aborted right away (per the 2026-07-30
design). There is no window in which a flaky connection or an accidental tab close is
recoverable — the round ends immediately, every time.

## Scope

Two sub-projects, both covered by this spec (confirmed with the user rather than splitting into
separate specs — B's identity-decoupling work is a prerequisite A's rejoin flow needs anyway):

- **A — persistent identity + lobby-phase rejoin.** A client that refreshes or reconnects can
  reclaim its seat.
- **B — mid-round recovery.** Reclaiming a seat mid-round without corrupting in-flight state
  (votes, guesser tracking, tie-break decider), plus a grace period before a disconnect is
  treated as final.

## Non-goals

- **Late joins mid-round.** A brand-new player (no prior seat/token in this room) is refused once
  a round is in progress — no spectator mode. Confirmed with the user; revisit as a separate spec
  if that changes.
- **Host-configurable timers (FR-34).** Named alongside this item in ROADMAP §7 but unrelated —
  separate work.
- **Runoff re-vote / Judge-the-Guesser** (§6 remainder).
- **Cross-device/cross-browser reconnection.** The persisted session lives in that browser's
  `localStorage`; switching devices mid-game isn't recoverable by this design. Acceptable for a
  same-device party-game use case.
- **Socket.IO's built-in connection-state recovery** (buffered-event replay across a brief
  network blip). It doesn't survive a full page reload — the client bundle re-initializes and
  loses the Socket.IO manager instance entirely — so it can't cover the refresh case NFR-3
  actually asks for. A custom rejoin protocol covers both the blip and the refresh case with one
  code path, so there's no reason to layer the built-in mechanism on top.

## Approach

The one hard architectural call this design makes: **decouple player identity from `socket.id`.**

Today `player.id === socket.id`, and that value is used everywhere identity is tracked: the
`connectedPlayers` map key, `Game#guesserId`, `VoteState`'s decider/tie-candidate tracking, vote
tally keys, `#lastMasterId`, and `Game.emitToPlayer`'s addressing (which relies on Socket.IO's
implicit per-socket room named after its own id). A reconnect gets a brand-new `socket.id` from
Socket.IO. If the reconnecting socket were made to "become" the old player without changing what
`player.id` means, every one of those stored references goes stale mid-round — a tie-break
decider that can no longer be matched, a vote tally keyed to someone who, as far as the map is
concerned, no longer exists.

Two ways to handle that:

1. **(Recommended) Give `Player` a stable, server-issued identity independent of the socket.**
   `player.id` (public, used everywhere it's used today) never changes across a reconnect; only
   the live `socket` reference is swapped. Every existing id-keyed reference elsewhere keeps
   working unmodified, because the id it stored never goes stale.
2. **Keep `id === socket.id` and rewrite every stored reference on reconnect.** A "rename" pass
   would have to reach into private fields across `Game`, `GuessingState`, and `VoteState`
   (`#guesserId`, `#deciderId`, `#tieCandidates`, vote-tally/vote-map keys, `#lastMasterId`) on
   every single reconnect. More invasive than option 1, and every future feature that captures an
   id has to remember to participate in the rename or it silently breaks reconnection later.

Option 1 is the design. It costs a mechanical migration (§6 below) but is the only version of
this feature that doesn't leave a standing trap for future code.

## Design

### 1. Player identity: stable `playerId` + private `token`

`Player` gains two new fields, generated once at first seating (`createRoom`/`joinRoom`), both
via `crypto.randomUUID()` (Node built-in, already available under ESM):

- **`playerId`** — replaces `socket.id` as `player.id` everywhere. Public: every player's `id` is
  already visible to the whole room today (e.g. for vote-target clicking), so keeping it public
  after this change is no change in exposure.
- **`token`** — a separate secret, sent to that one player only (via `emitToPlayer`, the same
  privacy pattern already used for the secret word), never included in the broadcast roster
  (`toDTO`). This is the credential that proves "I'm the same person reclaiming this seat" on a
  `rejoin`. Keeping it separate from `playerId` matters: if the public id doubled as the
  credential, anyone in the room could reclaim anyone else's seat just by rejoining with an id
  they can already see.

`Game#connectedPlayers` keys on `playerId` instead of `socket.id`. `Player#socket` becomes
swappable — a live connection, not the identity itself.

**`Game.emitToPlayer(playerId, event, data)`** changes its one line of addressing: instead of
`io.to(socketId).emit(...)` (which relies on Socket.IO's implicit per-socket room matching the id
string), it resolves the player's *current* socket first — `io.to(player.socket.id).emit(...)`.
This is the only place "how do we actually reach them" logic lives, so it's a single, contained
change.

### 2. Client session + rejoin

On a successful `createRoom`/`joinRoom`, the server sends the new `playerId`/`token` pair back to
that client once, in the private join-confirmation payload — never through the broadcast roster.
The client stores `{ roomCode, playerId, token }` in `localStorage` (key `insider:session`).

On mount, `app/page.js` checks for a saved session before defaulting to the menu view:

- Nothing saved → today's behavior, unchanged.
- Something saved → emit `rejoin` with the stored triple, show a brief "reconnecting…" state
  rather than assuming success.
- Server confirms → client receives `roomUpdated` plus a phase catch-up payload (§5) and drops
  straight into the game view.
- Server sends `rejoinError` (room gone, grace period already expired, token mismatch) → clear
  `localStorage`, fall back to the menu — same shape as today's `joinError` path.

The stored session is cleared on an explicit "leave" action, and self-invalidates once the room is
gone (a rejoin against a deleted room just fails like any other `rejoinError`) — no separate
cleanup mechanism needed.

### 3. Server rejoin protocol

A new `rejoin` handler in `server.js`, mirroring `joinRoom`'s shape: look up the game by room
code, then call `Game.reconnectPlayer(playerId, token, newSocket)`. That method:

- finds the player by `playerId`;
- rejects a `token` mismatch (guards against a guessed/forged `playerId` — `rejoinError`);
- cancels any pending disconnect-grace timer for them (§4);
- rebinds `player.socket` to `newSocket`;
- returns the player so `server.js` can `newSocket.join(roomCode)`, set `currentPlayerId` (§6),
  and trigger the catch-up send (§5).

### 4. Grace period before a disconnect is final

Today's `disconnect` handler removes the player and evaluates `endRoundReason` immediately (the
2026-07-30 design). That reaction is correct and stays unchanged — it just moves behind a
**20-second delay**, confirmed with the user as the grace window.

`Game.beginDisconnectGrace(playerId, onExpire)` starts a timer on disconnect. If it fires,
`onExpire` runs exactly what `server.js`'s disconnect handler does today (`removePlayer` →
`endRoundReason` → `resetGame`/roster refresh) — unchanged logic, just deferred. A `rejoin` within
the window calls `cancelDisconnectGrace` and nothing else happens; the seat was never actually
vacated.

The grace period applies uniformly to every player, not just Master/Insider — a disconnected
Commoner still gets 20 seconds to reclaim their seat before their vote/roster presence is
dropped. Their departure is potentially reversible for that whole window regardless of role, so
there's no reason to special-case which roles get the benefit of the doubt.

A `connected: false` flag is added to that player's roster entry (`Player`, `toDTO`) for the
duration of the grace period, so the rest of the room sees *why* someone's stalled — otherwise a
disconnected Guesser's turn just looks stuck for up to 20 seconds with no explanation.

### 5. Per-phase catch-up payload

Each `GameState` already emits a `{state, data}` shape once, in `enter()`. A new overridable hook
on the base class — `getCatchUpPayload(player)`, mirroring the existing `onPlayerLeft` hook from
the 2026-07-30 design — lets each state answer "what does *right now* look like," reusing the
same fields it already computed for its original emit rather than centralizing a state switch
elsewhere:

- **LobbyState** — nothing phase-specific; the roster refresh alone is sufficient.
- **SetupState** — `startTime`/`endTime`, personalized `overlayMessage`; `words` only if the
  reconnecting player is the Master (word selection always advances the state, so being here
  still means they haven't picked — the same invariant `enter()` already relies on).
- **GuessingState** — `startTime`/`endTime`, plus whoever currently holds the guessing baton, so
  `showGuesser`/`showGuessButton` land correctly.
- **RevealState** — `startTime`/`endTime`, `word`, `success`.
- **VoteState** — `startTime`/`endTime` and the live tally if mid-vote, or the tie-break shape
  (`deciderRole`, candidates, the tie-break's own `startTime`/`endTime`) if a tie-break is active.

This requires promoting each state's `startTime`/`endTime` (and other emitted fields) from
`enter()`-local variables to instance fields, so they can be read back later — mechanical, not new
logic.

Two things live at the `Game` level, outside any one state, run once right after a reconnect in
this order:

1. Rebind socket, full roster refresh (`emitRoomToPlayers`).
2. If `game.inProgress` and the player is Master or Insider: resend `wordAssigned` from
   `game.targetWord` (the word isn't owned by any one phase — it's valid from Setup through Vote).
3. `game.state.getCatchUpPayload(player)` sent as a normal `stateChange`. A no-op while still in
   Lobby.

### 6. Migration: `socket.id` → `currentPlayerId` in `server.js`

Since `player.id` is now the stable id, every place `server.js` currently compares against the
raw `socket.id` needs to route through a `currentPlayerId` tracked in the connection closure
instead (set at `createRoom`/`joinRoom`/`rejoin` time, the same way `currentRoomCode` already is):

- `game.handleClick(socket.id, data.clickedPlayer)` → `game.handleClick(currentPlayerId, data.clickedPlayer)`
- `gameToStart.isHost(socket.id)` → `gameToStart.isHost(currentPlayerId)`
- `game.hostId !== socket.id` (in `playAgain`/`returnToLobby`) → `game.hostId !== currentPlayerId`
- the `disconnect` handler's player lookup (`game.connectedPlayers.get(socket.id)`) →
  `.get(currentPlayerId)`

No behavioral change — just addressing the right identity. This is the concrete list of touch
points; nothing here is hidden complexity, it's mechanical fallout from §1.

## Testing

Extends the existing fake-socket/fake-`io` style. One new file, `tests/reconnection.test.js`:

- **Identity & rejoin** — `Game.reconnectPlayer`: correct token rebinds the socket; wrong token or
  unknown `playerId` is rejected; reconnecting mid-round leaves `guesserId`/`VoteState`'s
  decider/tally untouched (the direct regression test for the reason §1 exists at all).
- **Grace period** — using `node:test`'s built-in `mock.timers` (`enable`/`tick`/`reset`), exactly
  as `tests/stateTimers.test.js` already does for phase timers: reconnect-within-window cancels
  removal; timeout-without-reconnect reproduces today's `disconnect.test.js`-verified behavior
  exactly (removal, `endRoundReason`, round abort) — unchanged, only delayed.
- **Catch-up payloads** — one case per state asserting `getCatchUpPayload(player)`'s shape,
  including personalization (Setup's words-only-to-Master, VoteState's tie-break branch).
- **Addressing** — `emitToPlayer` resolves through the player's *current* socket after a rebind,
  catching a stale-`io.to(oldSocketId)` regression directly.

Consistent with this repo's established boundary (noted in `CLAUDE.md`), the actual `server.js`
wiring for `rejoin` and the disconnect-grace timer stays hand-verified only — multi-tab: kill a
tab, reconnect before/after 20s, confirm behavior. No new browser/integration harness.

## Behaviour change to be aware of

A disconnect no longer ends a round immediately — there's now a 20-second window where a departed
critical-role player's absence hasn't yet been confirmed as permanent. This is a deliberate,
user-confirmed trade-off (faster round-abort feedback vs. tolerance for flaky connections), not a
side effect. The `connected: false` indicator exists specifically so the room isn't left guessing
why the round appears to have stalled during that window.
