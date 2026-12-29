import { socket } from "../socket.js"
import { LobbyState } from "./states/LobbyState.js";
import { SetupState } from "./states/SetupState.js";
import { GuessingState } from "./states/GuessingState.js";
import { RevealState } from "./states/RevealState.js"
import { VoteState } from "./states/VoteState.js";
import Roles from "../components/constants/rolesEnum.js"
import { MIN_PLAYERS, MAX_PLAYERS } from "../components/constants/gameParam.js"

export default class Game {

    #connectedPlayers = new Map();
    #hostPlayer;
    #voteMap;
    #voteTally;

    constructor(code, io) {
        this.#code = code;
        this.#io = io;
        this.#state = new LobbyState(this);
        this.#targetWord = "not yet chosen"; // TEMP
        this.#voteMap = new Map(); 
        this.#voteTally = new Map();
    }

    #code;
    #io = null;
    #started = false;
    #state = null;
    #targetWord;
    #masterPlayer; // Current leader of round
    #lastMasterId = null; // rotation cursor: survives #resetRound on purpose
    #wordFound;
    #guesserId = null; // player who guessed correctly this round, or null (FR-24)


    addPlayer(player) {
        this.#connectedPlayers.set(player.id, player);
        console.log(`player ${player.name}, ${player.id} added to ${this.#code}. they have role ${player.roomRole}`)
        
        // set host player
        if (player.roomRole === Roles.ROOM.LEADER) {
            this.#hostPlayer = player; // Distinguish from current role (e.g. master)
        }

        // Emit update to people
        for (const player of this.#connectedPlayers.values()) {
            if (player.id === this.#hostPlayer.id) {
                player.roomRole = Roles.ROOM.LEADER;
            } else {
                player.roomRole = Roles.ROOM.MEMBER;
            }

            player.socket.emit("roleAssigned", {
                role: player.roomRole,
                masterId: this.#hostPlayer.id
            })
        }
    }

    removePlayer(player) {
        const wasHost = player.roomRole === Roles.ROOM.LEADER;

        this.#connectedPlayers.delete(player.id);
        const castChanged = this.#removeVote(player.id);        // leavers vote removed from total
        const receivedChanged = this.#removeVotesFor(player.id); // ghost candidate can't win a vote either
        if (castChanged || receivedChanged) {
            this.emit("updateVotes", Object.fromEntries(this.#voteTally));
        }

        // give host role to next player if the host fucking dc's
        if (wasHost) {
            const next = this.#connectedPlayers.values().next().value;
            if (next) {
                next.roomRole = Roles.ROOM.LEADER;
                this.#hostPlayer = next; // cache new host player
            } else {
                this.#hostPlayer = null;
            }
        }

        // let the running phase react (e.g. re-route the guessing turn)
        this.#state?.onPlayerLeft?.(player);
    }

    // drop a single voter's contribution from the tally. returns whether anything changed.
    #removeVote(voterId) {
        const previousVote = this.#voteMap.get(voterId);
        if (previousVote === undefined) return false;

        this.#voteMap.delete(voterId);
        const prevCount = this.#voteTally.get(previousVote);
        if (prevCount <= 1) {
            this.#voteTally.delete(previousVote);
        } else {
            this.#voteTally.set(previousVote, prevCount - 1);
        }
        return true;
    }

    // drop votes cast FOR a departed candidate too (ghost candidates can't win a vote) -
    // and free the voters who picked them so they can vote again. returns whether anything changed.
    #removeVotesFor(candidateId) {
        if (!this.#voteTally.has(candidateId)) return false;

        this.#voteTally.delete(candidateId);
        for (const [voterId, votedFor] of this.#voteMap.entries()) {
            if (votedFor === candidateId) this.#voteMap.delete(voterId);
        }
        return true;
    }

    // no players left then reclaim the room code for GameManager
    isEmpty() {
        return this.#connectedPlayers.size === 0;
    }

    // room at capacity, refuse further joins (ROADMAP §3)
    isFull() {
        return this.#connectedPlayers.size >= MAX_PLAYERS;
    }

    // check if leaver role is important for gmae to work (FR-32)
    wasCriticalRole(player) {
        return player.gameRole === Roles.GAME.MASTER || player.gameRole === Roles.GAME.INSIDER;
    }

    // round in progress (not in lobby state)
    get inProgress() {
        return !(this.#state instanceof LobbyState);
    }

    // why the round has to end, or null if it can carry on (FR-32)
    endRoundReason(leaver) {
        if (!this.inProgress) return null;
        // round already resolved (e.g. VoteState.finish() ran) -> a late departure isn't a round-ender
        if (this.#state?.isRoundOver?.()) return null;
        if (this.wasCriticalRole(leaver)) return "critical_role_left";
        if (this.#connectedPlayers.size < MIN_PLAYERS) return "too_few_players";
        return null;
    }

    // check if game should still run (critical role left or not enough players)
    shouldEndRound(leaver) {
        return this.endRoundReason(leaver) !== null;
    }

    hasPlayer(playerId) {
        return this.#connectedPlayers.has(playerId);
    }

    handleClick(from, to) {
        if (!this.hasPlayer(from)) return; // never act on a click from an unknown/spoofed identity (ROADMAP §8)

        if (this.#state instanceof LobbyState) {
            this.lobbyClick(from, to);
        } else if (this.#state instanceof VoteState) {
            // either a normal vote, or the Master's tie-break pick click depending on da state
            this.#state.onClick(from, to);
        }
        // if game state = yada yada yada

        // else if yada yada 

    }

    lobbyClick(from, to) {
        console.log ("ahahahaha");
    }

    votePlayer(from, to) {
        if (from === to) return;
        // can't vote for no master fool
        if (to === this.#masterPlayer?.id) return;
        const previousVote = this.#voteMap.get(from);
        // see if a vote has already been cast
        if (previousVote === to) return; // no change needed

        if (previousVote !== undefined) {
            // vote has been cast before
            const prevCount = this.#voteTally.get(previousVote);
            if (prevCount <= 1) {
                // delete entry if zero votes
                this.#voteTally.delete(previousVote);
            } else {
                // subtract by one otherwise
                this.#voteTally.set(previousVote, prevCount - 1);
            }
        }

        this.#voteMap.set(from, to);

        this.#voteTally.set(to, (this.#voteTally.get(to) || 0) + 1)

        console.log(this.#voteTally);

        this.emit("updateVotes", Object.fromEntries(this.#voteTally));

    }

    // get the current insider ooo scary (FR-32)
    get insiderPlayer() {
        for (const player of this.#connectedPlayers.values()) {
            if (player.gameRole === Roles.GAME.INSIDER) return player;
        }
        return undefined;
    }

    // whoever got the most votes getting slimed out or null if they aint got votes (FR-32)
    getTopVoteCandidates() {
        let maxVotes = 0;
        let candidates = [];
        for (const [id, count] of this.#voteTally.entries()) {
            if (count > maxVotes) {
                maxVotes = count;
                candidates = [id];
            } else if (count === maxVotes) {
                candidates.push(id);
            }
        }
        return { candidates, maxVotes };
    }

    // results of voting phase based on who got slimed (FR-32):
    //   voted out IS the insider -> citizens win
    //   voted out is NOT the insider or nobody was -> insider team wins
    resolveWinner(votedOutId) {
        if (votedOutId == null) return "insider";
        return votedOutId === this.insiderPlayer?.id ? "citizens" : "insider";
    }

    // clear all votes and reset the vote tally (FR-32)
    clearVotes() {
        this.#voteMap.clear();
        this.#voteTally.clear();
        this.emit("updateVotes", Object.fromEntries(this.#voteTally)); // so clients drop stale counts too
    }

    // reset all da bullshit
    #resetRound() {
        this.clearVotes();
        this.#masterPlayer = null;
        this.#targetWord = "not yet chosen";
        this.#wordFound = false;
        this.#guesserId = null;
        for (const player of this.#connectedPlayers.values()) {
            player.gameRole = Roles.UNDEFINED;
        }
    }

    // push a fresh per-socket room view to everyone after reset
    #broadcastRoom() {
        for (const player of this.#connectedPlayers.values()) {
            this.emitToPlayer(player.id, "roomUpdated", this.toDTO(player.id));
        }
    }

    // return to lobby w/ same players (FR-32); `abort` explains an interrupted round
    resetGame(abort = null) {
        this.#resetRound();
        this.#started = false;
        this.setState(new LobbyState(this)); // exit() of the current state clears its timer
        this.emit("stateChange", { state: "lobby", data: abort ?? {} });
        this.#broadcastRoom();
    }

    // player again w/ same players (FR-32)
    // CURRENTLY DOESN'T REASSIGN ROLES OR WORDS IMPORTANT!!!
    playAgain() {
        this.#resetRound();
        this.setState(new SetupState(this)); // re-assigns roles + word, then runs the phases
    }

    toDTO(socketId) {
        // setup roles by conversion
        const players = Array.from(this.#connectedPlayers.values()).map(p => ({
                id: p.id,
                name: p.name,
                roomRole: p.roomRole,
                gameRole: p.gameRole
            }))

        const hostPlayer = players.find(p => p.roomRole === Roles.ROOM.LEADER);
        console.log("processing room update");
        return {
            code: this.#code,
            players,
            hostId: hostPlayer ? hostPlayer.id : null,
            yourId: socketId
        }
    }

    start() {
        if (this.#started) return;
        this.#started = true;
        this.nextState(); // move from lobby to setup
    }




    setState(newState) {
        this.#state?.exit?.();
        this.#state = newState;
        this.#state.enter();
    }

    nextState() {
        if (this.#state instanceof LobbyState) {
            this.setState(new SetupState(this));
        } else if (this.#state instanceof SetupState) {
            this.setState(new GuessingState(this));
        } else if (this.#state instanceof GuessingState) {
            this.setState(new RevealState(this));
        } else if (this.#state instanceof RevealState) {
            this.setState(new VoteState(this));
        }

    }

    emit(event, data) { // To a room - everyone should know
        console.log("emitting", event, data)
        if (data === undefined) {
            this.#io.to(this.#code).emit(event); // Where data is not necessary
            return;
        }
        
        this.#io.to(this.#code).emit(event, data);
    }

    emitToPlayer(socketId, event, data) { // To a person - only they should know
        if (data === undefined) {
            this.#io.to(socketId).emit(event); // Where data is not necessary
            return;
        }
        
        this.#io.to(socketId).emit(event, data);
    }

    set targetWord(targetWord){
        this.#targetWord = targetWord;
    }

    get targetWord() {
        return this.#targetWord;
    }

    set masterPlayer(masterPlayer) {
        this.#masterPlayer = masterPlayer;
    }

    get masterPlayer() {
        return this.#masterPlayer;
    }

    // Master rotates by identity, so a departure can't invalidate the pick (ROADMAP §4)
    nextMaster() {
        const ids = [...this.#connectedPlayers.keys()];
        if (ids.length === 0) return null;

        const i = ids.indexOf(this.#lastMasterId); // -1 when unset or the last Master left
        const next = ids[(i + 1) % ids.length];    // -1 wraps to index 0
        this.#lastMasterId = next;
        return this.#connectedPlayers.get(next);
    }

    // the current room host's socket id (the LEADER)
    get hostId() {
        for (const player of this.#connectedPlayers.values()) {
            if (player.roomRole === Roles.ROOM.LEADER) return player.id;
        }
        return null;
    }

    // only the current host may take host-gated actions, e.g. starting the round (ROADMAP §8)
    isHost(socketId) {
        return this.hostId === socketId;
    }

    set wordFound(wordFound) {
        this.#wordFound = wordFound;
    }

    get wordFound() {
        return this.#wordFound;
    }

    // player who guessed correctly this round, or null if nobody has yet (FR-24)
    set guesserId(guesserId) {
        this.#guesserId = guesserId;
    }

    get guesserId() {
        return this.#guesserId;
    }

    get state() {
        return this.#state;
    }

    get connectedPlayers() {
        return this.#connectedPlayers;
    }

    // player map referred to as 'player' in states
    get players() {
        return this.#connectedPlayers;
    }

    get code() {
        return this.#code;
    }
}
