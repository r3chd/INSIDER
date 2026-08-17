import { test, mock } from "node:test";
import assert from "node:assert/strict";

import Game from "../models/Game.js";
import Player from "../models/Player.js";
import Roles from "../components/constants/rolesEnum.js";
import { SetupState } from "../models/states/SetupState.js";

const fakeSocket = (id) => ({ id, emit() {}, once() {}, join() {} });

// io mock that records the target of every emitToPlayer/emit call, so tests
// can tell which player received which "roleAssigned" payload.
// Names are distinct tokens (not single letters) so overlay-text assertions
// can't accidentally match a stray character in the template copy.
function makeCapturingGame(ids) {
  const captured = [];
  const io = { to: (target) => ({ emit: (event, data) => captured.push({ target, event, data }) }) };
  const game = new Game("ABCDE", io);
  ids.forEach((id, i) => {
    game.addPlayer(new Player(fakeSocket(id), `Name_${id}`, i === 0 ? Roles.ROOM.LEADER : Roles.ROOM.MEMBER));
  });
  return { game, captured };
}

function roleAssignedFor(captured, id) {
  return captured.find((c) => c.event === "roleAssigned" && c.target === id)?.data;
}

function stateChangeFor(captured, id) {
  return captured.find((c) => c.event === "stateChange" && c.target === id)?.data;
}

test("under 4 players, no one is assigned the Follower role", () => {
  const { game } = makeCapturingGame(["a", "b", "c"]);
  new SetupState(game).assignRoles();

  const roles = [...game.connectedPlayers.values()].map((p) => p.gameRole);
  assert.equal(roles.includes(Roles.GAME.FOLLOWER), false);
});

test("at 4+ players, exactly one Follower is assigned alongside Master and Insider", () => {
  const { game } = makeCapturingGame(["a", "b", "c", "d"]);
  new SetupState(game).assignRoles();

  const roles = [...game.connectedPlayers.values()].map((p) => p.gameRole);
  assert.equal(roles.filter((r) => r === Roles.GAME.MASTER).length, 1);
  assert.equal(roles.filter((r) => r === Roles.GAME.INSIDER).length, 1);
  assert.equal(roles.filter((r) => r === Roles.GAME.FOLLOWER).length, 1);
  assert.equal(roles.filter((r) => r === Roles.GAME.COMMONER).length, 1);
});

test("the Follower's private payload names the Insider; no one else's does", () => {
  const { game, captured } = makeCapturingGame(["a", "b", "c", "d"]);
  new SetupState(game).assignRoles();

  const players = [...game.connectedPlayers.values()];
  const follower = players.find((p) => p.gameRole === Roles.GAME.FOLLOWER);
  const insider = players.find((p) => p.gameRole === Roles.GAME.INSIDER);

  const followerPayload = roleAssignedFor(captured, follower.id);
  assert.equal(followerPayload.insiderId, insider.id);

  for (const player of players) {
    if (player.id === follower.id) continue;
    const payload = roleAssignedFor(captured, player.id);
    assert.equal(payload.insiderId, undefined);
  }
});

test("the Follower's setup overlay names the Insider; no one else's overlay does", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { game, captured } = makeCapturingGame(["a", "b", "c", "d"]);
    const setup = new SetupState(game);
    setup.enter(); // assigns roles, then emits each player's overlay message

    const players = [...game.connectedPlayers.values()];
    const follower = players.find((p) => p.gameRole === Roles.GAME.FOLLOWER);
    const insider = players.find((p) => p.gameRole === Roles.GAME.INSIDER);

    const followerMessage = stateChangeFor(captured, follower.id).data.overlayMessage;
    assert.ok(followerMessage.includes(insider.name), `expected Follower overlay to name ${insider.name}: "${followerMessage}"`);

    for (const player of players) {
      if (player.id === follower.id) continue;
      const message = stateChangeFor(captured, player.id).data.overlayMessage;
      assert.ok(!message.includes(insider.name), `overlay for ${player.id} leaked the Insider's name: "${message}"`);
    }

    setup.exit(); // clear the pending word-pick fallback timer
  } finally {
    mock.timers.reset();
  }
});
