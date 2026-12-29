import { test } from "node:test";
import assert from "node:assert/strict";

import Game from "../models/Game.js";
import Player from "../models/Player.js";
import Roles from "../components/constants/rolesEnum.js";
import { VoteState } from "../models/states/VoteState.js";

// ROADMAP §8: the server must never trust a client-supplied "who's acting" claim --
// it must derive the acting player from the socket itself, and refuse anyone who
// isn't actually seated in the room.

const fakeSocket = (id) => ({ id, emit() {}, once() {}, join() {} });

// A game already in VoteState, with roles assigned and every emit captured.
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

  captured.length = 0;
  game.setState(new VoteState(game));
  return { game, captured };
}

const lastResult = (captured) =>
  captured.filter((e) => e.event === "stateChange" && e.data.state === "result").at(-1)?.data.data;

test("isHost is true only for the room's current host", () => {
  const io = { to: () => ({ emit() {} }) };
  const game = new Game("ABCDE", io);
  game.addPlayer(new Player(fakeSocket("host"), "host", Roles.ROOM.LEADER));
  game.addPlayer(new Player(fakeSocket("guest"), "guest", Roles.ROOM.MEMBER));

  assert.equal(game.isHost("host"), true);
  assert.equal(game.isHost("guest"), false);
  assert.equal(game.isHost("nobody"), false);
});

test("a click from a socket id that isn't a connected player of this game is ignored", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("mallory", "ins"); // "mallory" was never added to this room
  game.state.handleTimerExpired();
  assert.equal(
    lastResult(captured).winningTeam,
    "insider",
    "the forged vote must not count -- nobody really voted"
  );
  game.state.exit();
});

test("a real player's vote still counts once the membership check is in place", () => {
  const { game, captured } = makeVotingGame();
  game.handleClick("c1", "ins");
  game.handleClick("c2", "ins");
  game.state.handleTimerExpired();
  assert.equal(lastResult(captured).winningTeam, "citizens");
  game.state.exit();
});
