# INSIDER — Roadmap & Future Feature Implementations

A reference list of the work remaining on the project, ordered roughly by value/dependency.
The core single-round loop (create/join → setup → guessing → reveal → **vote** → result →
Play Again / Return to Lobby) is **done**. Everything below is what's left.

Sources of truth: requirements in `INSIDER.md` (FR-/NFR- IDs referenced below), rules in
`INSIDER.md`, architecture notes in `CLAUDE.md`.

Status legend: ☐ not started · ◐ partial · ☑ done

---

## 1. Disconnect handling & host hand-off  ☑  *(done)*

**Why first:** the first thing real multiplayer testing breaks. Relevant: FR-7, FR-8, NFR-4.

**Done:** `server.js`'s `disconnect` now resolves the leaver's room (tracked per-socket as
`currentRoomCode`) and calls `gameManager.removePlayer`. `Game.removePlayer` drops the leaver's
cast vote (`#removeVote`) and, if they were the `ROOM.LEADER`, promotes the next remaining player
to host (keeping `#hostPlayer` in sync). `Game.isEmpty()` lets `GameManager` reclaim empty rooms.
If the departure doesn't break the round the roster is just re-broadcast (`roomUpdated`); otherwise the
round bails to the lobby via `resetGame()`. `Game.shouldEndRound(leaver)` makes that call: a round in
progress ends when the **Master or Insider** leaves (`Game.wasCriticalRole`) **or** the table drops
below `MIN_PLAYERS` (4). That reset exposed a latent bug — `SetupState`/`RevealState` never cancelled their
phase timers on `exit()` — now fixed so a stale timer can't start a phantom round. Covered by
`tests/disconnect.test.js` and `tests/stateTimers.test.js`.

**Round reactions (follow-up):** the above only kept the roster in sync — it didn't make the *round
itself* react. `GameState.onPlayerLeft(player)` is a new overridable hook that `Game.removePlayer`
calls as its final statement, so any phase can respond to a departure. `GuessingState` uses it to
re-route the turn to a remaining player immediately if the active guesser disconnects, instead of
stalling until the phase timer expires. `VoteState.onPlayerLeft` drops departed players from the
tie-break candidate list so the Master is never asked to pick a ghost. `Game.endRoundReason(leaver)`
names *why* an in-progress round has to end (`"critical_role_left"` | `"too_few_players"`), and
`resetGame(abort)` carries that reason (plus `TEXT.abort` copy) to the client so players see who left
and why, instead of a bare "not assigned" message. Covered by the expanded `tests/disconnect.test.js`,
`tests/guessingFlow.test.js`, and `tests/voteFlow.test.js` (32 → 49 tests total).

**Original problem (historical — fixed by the "Done:" work above, kept here for context):**
before this landed, `server.js`'s `disconnect` handler was `players.delete[socket.id]` — a no-op
(it indexed the `delete` operator instead of calling `Map.prototype.delete`). Closed tabs lingered
as "ghost" players and still counted toward `MIN_PLAYERS`; a disconnecting **host** stuck the room
(start / Play Again / Return to Lobby are gated on `game.hostId === socket.id`, and `ROOM.LEADER`
was never reassigned); empty rooms were never reclaimed from `GameManager`. The fix wired up
pieces that already existed but weren't hooked up yet — `GameManager.removePlayer(roomCode, player)`,
`GameManager.deleteGame(code)`, `Game.removePlayer(player)` — to resolve the leaver's `Game` on
`disconnect`, add `Game.isEmpty()`, hand off the host role, end the round on a critical departure,
and re-broadcast the roster, per the "Done:" paragraph above. The original TDD cases (non-host
leaves, host leaves, last player leaves, voter leaves) are the older half of
`tests/disconnect.test.js`.

---

## 2. Clean up dead code  ☑  *(done)*

Removed the code that conflicted with the live App Router build:
- `models/states/GameContext.js` — unused placeholder. Deleted.
- `models/Room.js` — fully commented out (`Game.js` is the real room aggregate). Deleted.
- `app/page.js` — had a second, dead `return` block (only the first ever rendered). Removed, along
  with the now-unused `Lobby` import.
- `components/Lobby/` (`Lobby.jsx` + `Lobby.module.css`) — found while removing the dead `return`
  above: the component was entirely commented out (same pattern as `Room.js`) and its only call
  site was the dead block. Deleted the directory.
- `utils/insertText.js` — dead: imports a non-existent named `{ TEXT }` from
  `components/constants/text.js` (which only has a default export, so the import is `undefined`),
  and its replace regex matches the literal string `{{varName}}` rather than interpolating the
  variable name, so it could never have substituted a real placeholder like `{{name}}` anyway.
  Deleted.
- `npm run lint` is still stale and broken: `next lint` was removed in recent Next.js versions, so
  the script fails immediately (`Invalid project directory provided, no such directory: .../lint`).
  Confirmed pre-existing, not caused by this cleanup or by `disconnect-round-reactions` — it failed
  the same way on the pre-branch baseline (`8433f96`). Left as-is; `npm run lint` in `CLAUDE.md`
  still shouldn't be trusted at face value.

Verified with `npm test` (51/51 passing) and `npm run build` (compiles clean) after the removals.

---

## 3. Reconcile & centralize player-count + timer config  ☑  *(done)*

Relevant: FR-1, FR-10, FR-11. Resolved in favor of the design doc's numbers:
- **Min players:** `MIN_PLAYERS = 3` (was 4). `SetupState.assignRoles` already only required 2+
  players (Master + at least one other), so a 3-player round (Master, Insider, one Commoner) needs
  no role-assignment changes — just the constant. The disconnect tests that hardcoded a 4-player
  "full minimum table" (`FULL_ROLES` in `tests/disconnect.test.js`) were rewritten for the new
  3-player minimum.
- **Max players:** `MAX_PLAYERS = 8` (was 6), now **enforced on join**: `Game.isFull()` and
  `GameManager.addPlayer()` (which now returns `{ ok, reason? }` instead of nothing) refuse a join
  once the room is at capacity; `server.js`'s `joinRoom` handler emits `joinError` with
  `reason: "room_full"` instead of seating the player, and the client shows "Room is full."
  `MAX_PLAYERS` was also fixed to be a **named** export (it was a stray `export default`, the only
  one in `gameParam.js`) — see the updated import in `PlayerDisplay.jsx`.
- **Centralized:** both player-count constants and every phase-timer duration (Setup, Guessing,
  Reveal, Vote, tie-break) now live in `components/constants/gameParam.js` as `MIN_PLAYERS`,
  `MAX_PLAYERS`, and a `TIMERS` object; the state classes (`SetupState`, `GuessingState`,
  `RevealState`, `VoteState`) read their `#duration`/`#tieDuration` from `TIMERS` instead of
  hardcoding the millisecond literal locally.

Covered by `tests/roomCapacity.test.js` (`isFull()`, `GameManager.addPlayer` accept/reject) plus the
rewritten minimum-table cases in `tests/disconnect.test.js`. Verified with `npm test` (54/54) and
`npm run build`.

---

## 4. Master rotation between rounds  ☑  *(done)*

Relevant: §6 tech debt. Play Again used to reuse the same Master every round — worse, the Master was
tracked by a frozen array index set at `start()`, so a shrunken roster (a player left mid-game) could
point past the end of the array and leave the Master `null`, crashing `SetupState`. Fixed by tracking
the Master by player id instead: `Game.nextMaster()` walks the connected-player map from a rotation
cursor (`#lastMasterId`, which deliberately survives the round reset) and wraps around, so `playAgain()`
after a departure always assigns a valid Master instead of throwing.

---

## 5. Follower role  ☑  *(done)*

Relevant: FR-13, FR-16. `SetupState.assignRoles()` now assigns a Follower — uniformly at random
from the non-Master, non-Insider pool — whenever the lobby has **`FOLLOWER_MIN_PLAYERS` (4) or
more** players (new constant in `gameParam.js`, alongside `MIN_PLAYERS`/`MAX_PLAYERS`); below that,
behavior is unchanged (Master + Insider + Commoners only). The Follower is on the Insider's team and
is told who the Insider is: their `roleAssigned` payload gets an extra `insiderId` field that no
other player's payload carries, and their setup overlay (`TEXT.overlay.follower`) names the Insider
by name — `{{insiderName}}` is interpolated server-side (it's a secret only `SetupState` can see),
unlike the public `{{name}}` (Master) placeholder the client fills in. Win resolution needed **no
changes**: `resolveWinner()` already just checks whether the Insider was voted out, and the client
only ever renders the binary `"INSIDER WINS"` / `"CITIZENS WIN"` label, which already covers the
Follower being on the Insider side. A Follower disconnecting mid-round is **not** treated as
critical (`wasCriticalRole` stays Master/Insider-only) since nothing mechanically depends on them.
Voting is unchanged — the Follower is voteable exactly like a Commoner. Covered by
`tests/roleAssignment.test.js` (no Follower under 4 players, exactly one Follower at 4+, correct
`insiderId` on the Follower's payload only, and the setup overlay text naming the Insider only to
the Follower).

---

## 6. Upgrade the tie-break (runoff / "Guesser decides")  ◐

Relevant: FR-24, FR-29, FR-31.

**Done — "Guesser decides" branch (FR-24, FR-31):** `Game` now records who guessed correctly.
`GuessingState` sets `game.guesserId` to whoever currently holds the turn baton the moment the
Master fires `wordFound` — that player *is* the Guesser (FR-24). `VoteState.startTieBreak`
picks a decider from that: the Guesser, if one was recorded, is still in the room, and isn't
themselves one of the tied candidates; the Master otherwise (no Guesser recorded, the Guesser is
tied, or the Guesser already left) — matching FR-31's two branches. The `tiebreak` `stateChange`
payload carries `deciderId`/`deciderRole` so the client can name the right person
(`Game.jsx`'s tie-break message branches on `deciderRole`). A late-breaking edge case: if the
Guesser-as-decider disconnects *during* the 15s window, `VoteState.onPlayerLeft` re-derives the decider through the
same `#pickDecider` logic (rather than a separately-hardcoded fallback) and re-broadcasts the
`tiebreak` state — reusing the original `startTime` so the client's countdown doesn't restart —
whenever it actually changes, so clients never sit staring at a stale "the Guesser decides"
message (a departing Master already force-ends the round via the existing `wasCriticalRole` path,
so that direction needs no new handling). `#pickDecider` also refuses to hand the decision to the
**Insider or Follower** even when they're the recorded Guesser and not a tied candidate — either
would just eliminate whichever candidate protects their own team, so the Master decides instead.
Separately, `GuessingState.exit()` now removes both the `wordFound` listener registered in
`enter()` and the `nextTurn` listener registered for whoever currently holds the turn baton in
`#passTurnTo`; left dangling (as they were before this fix), a stale listener from an aborted or
already-finished round could fire later against a dead `GuessingState` instance — corrupting
`guesserId` for a subsequent round (`wordFound`), or re-broadcasting `showGuesser`/
`showGuessButton` into whatever phase the room has since reached if that same player holds the
turn again (`nextTurn`). Covered by `tests/guessingFlow.test.js` (guesser recording, both listener
cleanups) and `tests/voteFlow.test.js` (decider selection incl. the Insider/Follower exclusion,
the fallback edge cases, the disconnect hand-off, and the re-broadcast).

**Known limitation:** the `tiebreak` payload's `deciderRole` (and, by extension, `deciderId`
compared against the already-public Master id) can let attentive players deduce that the recorded
Guesser is on the Insider's team — if the round's `showGuesser` history shows the Guesser alive,
uncontested, and not among the tied candidates, yet the Master decides anyway, the Insider/Follower
exclusion in `#pickDecider` is the only explanation. This is a property of FR-31's specified
fallback rule itself (any implementation that lets the Guesser decide unless they're on the
Insider's team is deducible this way from information — who held the turn, who's tied, who's still
in the room — that's already public), not a bug introduced by this implementation; no fix is
planned short of redesigning the fallback rule.

**Still open:**

- **Runoff re-vote:** add a second vote round between tied candidates instead of settling every
  tie by a single decider's choice. This is a distinct mechanic from FR-31 (which specifies a
  decider, not a re-vote), not an extension of the work above.
- *(Optional, FR-29)* **Judge the Guesser** step before the final vote: a majority "yes" resolves
  the round based on whether the Guesser is the Insider.

---

## 7. Reconnection / state recovery + host-configurable timers  ☐

- **Reconnection / state recovery** (NFR-3, NFR-4): a refreshing or late-joining client can
  recover the current room/game state rather than landing in a blank/limbo view.
- **Host-configurable timers** (FR-34): let the host adjust Q&A and discussion/vote durations
  before/at start (depends on the centralized timer config from step 3).

---

## 8. Action authorization hardening  ☑  *(done)*

Relevant: FR-26, NFR-1. Investigation corrected the roadmap's original premise: `nextTurn` and
`wordFound` were never actually spoofable — `GuessingState` registers those listeners on the
literal Socket.IO connection object of the active guesser / Master
(`this.#activeSocket.once("nextTurn", ...)`, `this.#masterSocket.once("wordFound", ...)`), and a
Socket.IO listener bound to one socket only fires for events emitted on that same connection, so a
different client's socket cannot trigger them.

The real gaps were in `server.js`:

- **`playerClicked`**: trusted the client-supplied `data.clickingPlayer` / `data.room` fields
  instead of the connection's own `socket.id` / server-tracked `currentRoomCode`. A modified
  client could claim any other in-room player's id and cast a vote, or resolve a tie-break, as
  them. Fixed by deriving both from the connection itself — `game.handleClick(socket.id,
  data.clickedPlayer)` against `gameManager.getGame(currentRoomCode)` — and dropping the
  now-unused `clickingPlayer`/`room` fields from the client's emit (`Game.jsx`).
- **`startGame`**: had no host check at all, unlike `playAgain`/`returnToLobby` which both already
  gate on `game.hostId === socket.id`. Any connected player could start the round. Fixed with a new
  `Game.isHost(socketId)` predicate (mirrors the existing `isFull()` pattern), applied the same way
  the other two host-gated actions already were.
- **Defense in depth:** `Game.handleClick(from, to)` — the single chokepoint every click/vote flows
  through — now refuses to act at all when `from` isn't a connected player of that game
  (`hasPlayer(from)`, which already existed but was unused). This closes cross-room injection (a
  socket acting against a room it was never added to) independent of the `playerClicked` fix above.

Covered by `tests/actionAuthorization.test.js`: `isHost` true only for the current host, and a
vote from an unknown/non-member socket id is ignored while a real player's vote still counts. The
`socket.id`-vs-payload swap and the `startGame` host guard themselves live in `server.js`, which
(like `playAgain`/`returnToLobby`'s pre-existing host checks) has no automated test harness in this
project — verified by code review and the full suite staying green, not by a dedicated test.
Verified with `npm test` (72/72) and `npm run build`.

---

## 9. (Stretch) Persistence + deployability  ☐

Relevant: NFR-5, NFR-6. Current build is in-memory only — a server restart wipes all rooms.
- Add a persistence layer (README targets **MongoDB**).
- Optionally split frontend/backend hosting (today a single combined Node process).

---

## 10. Broaden automated test coverage  ◐

Only vote/win resolution is covered today (`tests/voteResolution.test.js`,
`tests/voteFlow.test.js`, run via `npm test`). The rest of the flow is hand-tested only. Add
coverage as each feature above lands (disconnect, role assignment incl. Follower, Master
rotation, tie-break branches, config enforcement).

**Now covered:** Master rotation (`nextMaster()`'s cursor wrap-around, `playAgain()` after a
departure), abort reason codes (`endRoundReason` → `critical_role_left` / `too_few_players`), the
guessing baton re-route on disconnect, tie-candidate pruning in `VoteState.onPlayerLeft`,
room-capacity enforcement (`Game.isFull()`, `GameManager.addPlayer` accept/reject), role
assignment incl. the Follower threshold, its private `insiderId` reveal, and the setup overlay text
that names the Insider to the Follower, and the Guesser-decides tie-break routing (guesser
recording and its listener cleanup, decider selection incl. the Insider/Follower exclusion, the
guesser-already-left / guesser-disconnects-mid-tie-break fallbacks, and the decider-change
re-broadcast) — see `tests/disconnect.test.js`, `tests/guessingFlow.test.js`,
`tests/voteFlow.test.js`, `tests/roomCapacity.test.js`, `tests/roleAssignment.test.js` (32 → 69 tests),
and the action-authorization membership gate on `Game.handleClick` plus the `isHost` host-gate
predicate (§8) — see `tests/actionAuthorization.test.js` (69 → 72 tests).
Still hand-tested only: the runoff re-vote and Judge-the-Guesser branches (§6), and the `server.js`
wiring itself (the `playerClicked` identity swap and the `startGame` host guard) since this project
has no browser/integration harness.
