import { test } from "node:test";
import assert from "node:assert/strict";

import Game from "../models/Game.js";
import Player from "../models/Player.js";
import Roles from "../components/constants/rolesEnum.js";
import { VoteState } from "../models/states/VoteState.js";

const fakeSocket = (id) => ({ id, emit() {}, once() {}, join() {} });

// A game already in VoteState, with roles assigned and every emit captured.
// extraRoles lets a test seat additional players (e.g. a ghost candidate) beyond the base four.
function makeVotingGame(extraRoles = {}) {
  const captured = [];
  const io = { to: () => ({ emit: (event, data) => captured.push({ event, data }) }) };
  const game = new Game("ABCDE", io);

  const roles = { m: Roles.GAME.MASTER, ins: Roles.GAME.INSIDER, c1: Roles.GAME.COMMONER, c2: Roles.GAME.COMMONER, ...extraRoles };
  Object.keys(roles).forEach((id, i) => {
    game.addPlayer(new Player(fakeSocket(id), id, i === 0 ? Roles.ROOM.LEADER : Roles.ROOM.MEMBER));
  });
  for (const [id, role] of Object.entries(roles)) {
    game.connectedPlayers.get(id).gameRole = role;
    if (role === Roles.GAME.MASTER) game.masterPlayer = game.connectedPlayers.get(id);
  }

  captured.length = 0;          // ignore role-assignment chatter
  game.setState(new VoteState(game)); // fires enter()
  return { game, captured };
}

// emit("stateChange", {state, data}) -> captured {event, data:{state, data}}
const lastResult = (captured) =>
  captured.filter((e) => e.event === "stateChange" && e.data.state === "result").at(-1)?.data.data;
const has = (captured, state) =>
  captured.some((e) => e.event === "stateChange" && e.data.state === state);

test("entering VoteState announces the vote phase", () => {
  const { game, captured } = makeVotingGame();
  assert.ok(has(captured, "vote"));
  game.state.exit();
});

test("clear majority on the insider -> citizens win", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "ins");
  game.handleClick("m", "c1");           // master vote for someone else
  game.state.handleTimerExpired();
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

test("clear majority on a commoner -> insider team wins", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("ins", "c1");
  game.handleClick("c2", "c1");
  game.state.handleTimerExpired();
  assert.equal(lastResult(captured).winningTeam, "insider");
  game.state.exit();
});

test("nobody voted -> insider team wins, no tiebreak", () => {
  const { game, captured } = makeVotingGame();
  game.state.handleTimerExpired();
  assert.equal(has(captured, "tiebreak"), false);
  assert.equal(lastResult(captured).winningTeam, "insider");
  game.state.exit();
});

test("a tie opens a Master-decides step instead of resolving immediately", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "c1");          // 1-1 tie between ins and c1
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));
  assert.equal(lastResult(captured), undefined); // not resolved yet
  game.state.exit();
});

test("only the Master can break a tie, and their pick resolves the winner", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "c1");          // tie: ins vs c1
  game.state.handleTimerExpired();

  game.handleClick("c1", "ins");         // a non-master pick is ignored
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "ins");          // master eliminates the insider
  assert.equal(lastResult(captured).winningTeam, "citizens");

  game.state.exit(); // clear pending timers so the test process can exit
});

// FR-31: when the Guesser isn't among the tied candidates, they break the tie instead of the Master
test("the Guesser decides the tie when they are not among the tied candidates", () => {
  const { game, captured } = makeVotingGame();
  game.guesserId = "c2"; // c2 correctly guessed the word this round
  game.handleClick("c1", "ins");
  game.handleClick("m", "c1");           // 1-1 tie: ins vs c1 -- c2 is not one of them
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));

  game.handleClick("m", "ins");          // the Master's pick is now ignored
  assert.equal(lastResult(captured), undefined);

  game.handleClick("c2", "c1");          // the Guesser's pick resolves it
  assert.equal(lastResult(captured).winningTeam, "insider");
  game.state.exit();
});

// FR-31: Guesser in the tie -> the Master decides (unchanged behavior)
test("the Master decides when the Guesser is one of the tied candidates", () => {
  const { game, captured } = makeVotingGame();
  game.guesserId = "c1"; // c1 guessed correctly but is also tied
  game.handleClick("c1", "ins");
  game.handleClick("c2", "c1");          // 1-1 tie: ins vs c1 -- c1 (the Guesser) is tied
  game.state.handleTimerExpired();

  game.handleClick("c1", "ins");         // the Guesser's pick is ignored -- they're a candidate, not decider
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "ins");          // Master decides as usual
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

test("the Master decides when the recorded Guesser has already left the room", () => {
  const { game, captured } = makeVotingGame();
  game.guesserId = "ghost"; // recorded guesser is no longer in the room
  game.handleClick("c1", "ins");
  game.handleClick("c2", "c1");          // 1-1 tie: ins vs c1
  game.state.handleTimerExpired();

  game.handleClick("c2", "ins");         // a non-master pick is ignored (the ghost isn't the decider)
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "ins");
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

// a decider on the Insider's team would just eliminate whichever candidate helps their own team
test("the Master decides when the Guesser is the Insider (an Insider-team decider could rig the vote)", () => {
  const { game, captured } = makeVotingGame();
  game.guesserId = "ins"; // the Insider happened to hold the turn when the word was found
  game.handleClick("m", "c1");
  game.handleClick("ins", "c2");         // 1-1 tie: c1 vs c2 -- the Insider is not a candidate
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));

  game.handleClick("ins", "c1");         // the Insider's pick is ignored -- not a valid decider
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "c1");           // the Master decides instead
  assert.equal(lastResult(captured).winningTeam, "insider");
  game.state.exit();
});

test("the Master decides when the Guesser is the Follower (also on the Insider's team)", () => {
  const { game, captured } = makeVotingGame({ f: Roles.GAME.FOLLOWER });
  game.guesserId = "f";
  game.handleClick("m", "c1");
  game.handleClick("ins", "c2");         // 1-1 tie: c1 vs c2 -- the Follower is not a candidate
  game.state.handleTimerExpired();

  game.handleClick("f", "c1");           // the Follower's pick is ignored -- not a valid decider
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "c1");
  assert.equal(lastResult(captured).winningTeam, "insider");
  game.state.exit();
});

test("the Master takes over deciding if the Guesser disconnects before deciding", () => {
  const { game, captured } = makeVotingGame();
  game.guesserId = "c2";
  game.handleClick("c1", "ins");
  game.handleClick("m", "c1");           // tie: ins vs c1; c2 (the Guesser) is the decider
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));

  game.removePlayer(game.connectedPlayers.get("c2")); // the decider disconnects mid tie-break

  game.handleClick("m", "ins");          // the Master can now decide immediately
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

// a client left showing "the Guesser slimes someone out" after the decider silently
// changed to the Master would never learn who to actually wait on
test("the decider reassignment is re-broadcast so clients don't show a stale decider", () => {
  const { game, captured } = makeVotingGame();
  const tiebreaks = () =>
    captured.filter((e) => e.event === "stateChange" && e.data.state === "tiebreak").map((e) => e.data.data);

  game.guesserId = "c2";
  game.handleClick("c1", "ins");
  game.handleClick("m", "c1");           // tie: ins vs c1; c2 (the Guesser) is the decider
  game.state.handleTimerExpired();

  const first = tiebreaks().at(-1);
  assert.equal(first.deciderRole, "guesser");

  game.removePlayer(game.connectedPlayers.get("c2")); // the decider disconnects mid tie-break

  const latest = tiebreaks().at(-1);
  assert.equal(latest.deciderRole, "master", "clients must be told the decider changed");
  assert.equal(latest.deciderId, game.masterPlayer.id);
  assert.equal(latest.endTime, first.endTime, "the countdown must not restart");
  game.state.exit();
});

test("resetGame returns everyone to the lobby and clears the round", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");        // some votes on the board
  game.resetGame();                      // setState(Lobby) also clears the vote timer

  assert.equal(game.state.constructor.name, "LobbyState");
  assert.deepEqual(game.getTopVoteCandidates(), { candidates: [], maxVotes: 0 });
  assert.equal(game.connectedPlayers.get("ins").gameRole, Roles.UNDEFINED);
  assert.ok(has(captured, "lobby"));
  assert.ok(captured.some((e) => e.event === "roomUpdated"));
});

test("a tied candidate leaving collapses the tie to the survivor", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "c1");          // 1-1 tie between ins and c1
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));

  game.removePlayer(game.connectedPlayers.get("c1"));

  // only ins is left standing, so they are the one voted out
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

test("one of three tied candidates leaving keeps the tie-break open", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("m", "ins");
  game.handleClick("ins", "c1");
  game.handleClick("c1", "c2");          // three-way 1-1-1 tie
  game.state.handleTimerExpired();
  assert.ok(has(captured, "tiebreak"));

  game.removePlayer(game.connectedPlayers.get("c2")); // 2 candidates left
  assert.equal(lastResult(captured), undefined, "still waiting on the Master");

  game.handleClick("m", "c2");           // the departed candidate is no longer pickable
  assert.equal(lastResult(captured), undefined);

  game.handleClick("m", "ins");          // Master picks from the survivors
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});

// Finding 1: a departure after the round has already resolved must not be
// treated as a round-ending event, even though `#state` is still VoteState.
test("endRoundReason is null once the round has already resolved", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "ins");         // clear majority -> insider voted out, citizens win
  game.state.handleTimerExpired();
  assert.ok(lastResult(captured), "the round should already be finished");

  const insider = game.connectedPlayers.get("ins");
  game.removePlayer(insider); // insider's tab closes right after the result screen appears

  assert.equal(
    game.endRoundReason(insider),
    null,
    "a departure after the result is announced must not read as a round-ending departure"
  );
  game.state.exit();
});

// Finding 2: votes cast FOR a departed player must be dropped from the live
// tally too, not just pruned from an already-started tie-break.
test("a ghost candidate's votes are dropped from the live tally, not just the tie-break", () => {
  const { game, captured } = makeVotingGame({ c3: Roles.GAME.COMMONER });
  game.handleClick("c1", "c3");
  game.handleClick("c2", "c3");          // c3: 2 votes (the current outright leader)
  game.handleClick("m", "ins");          // ins: 1 vote (would be the correct leader once c3 is gone)

  game.removePlayer(game.connectedPlayers.get("c3")); // c3 disconnects mid-vote, roster still legal size

  game.state.handleTimerExpired();
  assert.equal(
    lastResult(captured).winningTeam,
    "citizens",
    "a departed ghost's votes must not outrank the real (still-present) leader"
  );
  game.state.exit();
});
