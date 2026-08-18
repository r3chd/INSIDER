import { GameState } from "./GameState.js"
import Roles from "../../components/constants/rolesEnum.js";
import { TIMERS } from "../../components/constants/gameParam.js";

export class VoteState extends GameState {
    #game;
    #duration = TIMERS.VOTE; // main voting window
    #tieDuration = TIMERS.TIE_BREAK; // how long the decider has to break a tie (this is temp we'll probs make it a revote afterwards)

    #voteTimer;
    #tieTimer;
    #tieCandidates = null; // non-null while waiting on the decider to break a tie
    #deciderId = null; // who gets to break the tie: the Guesser, or the Master as fallback (FR-31)
    #tieStartTime; // persisted so a decider-reassignment re-broadcast doesn't restart the countdown
    #finished = false;

    constructor(game) {
        super();
        this.#game = game;
    }

    enter() {
        this.#game.clearVotes(); // reset vote state for all players
        const startTime = Date.now();
        this.#game.emit("stateChange", {
            state: "vote",
            data: {
                startTime,
                endTime: startTime + this.#duration
            }
        });
        this.#voteTimer = setTimeout(() => this.handleTimerExpired(), this.#duration);
    }

    // routed here from Game.handleClick while this state is active
    onClick(from, to) {
        if (this.#finished) return;

        if (this.#tieCandidates) {
            // only the decider (Guesser or, as fallback, the Master) can break the tie
            if (from === this.#deciderId && this.#tieCandidates.includes(to)) {
                this.finish(to);
            }
            return;
        }

        this.#game.votePlayer(from, to);
    }

    handleTimerExpired() {
        const { candidates, maxVotes } = this.#game.getTopVoteCandidates();

        if (maxVotes === 0 || candidates.length === 0) {
            this.finish(null); // nobody voted -> insider team wins
        } else if (candidates.length === 1) {
            this.finish(candidates[0]); // clear leader is voted out
        } else {
            this.startTieBreak(candidates); // tie -> Guesser/Master decides (see #pickDecider)
        }
    }

    startTieBreak(candidates) {
        this.#tieCandidates = candidates;
        this.#deciderId = this.#pickDecider(candidates);
        this.#tieStartTime = Date.now();
        this.#emitTieBreak();
        // decider ran out of time -> null -> insider team wins
        this.#tieTimer = setTimeout(() => this.finish(null), this.#tieDuration);
    }

    #emitTieBreak() {
        this.#game.emit("stateChange", {
            state: "tiebreak",
            data: {
                candidates: this.#tieCandidates,
                deciderId: this.#deciderId,
                deciderRole: this.#deciderId === this.#game.masterPlayer?.id ? "master" : "guesser",
                startTime: this.#tieStartTime,
                endTime: this.#tieStartTime + this.#tieDuration
            }
        });
    }

    // FR-31: the Guesser decides if they're recorded, still around, not tied themselves, and not
    // on the Insider's team (an Insider/Follower decider could just eliminate whoever helps their
    // own team); the Master decides otherwise
    #pickDecider(candidates) {
        const guesserId = this.#game.guesserId;
        const guesser = guesserId ? this.#game.connectedPlayers.get(guesserId) : null;
        const guesserEligible = guesser
            && guesser.gameRole !== Roles.GAME.INSIDER
            && guesser.gameRole !== Roles.GAME.FOLLOWER
            && !candidates.includes(guesserId);
        return guesserEligible ? guesserId : (this.#game.masterPlayer?.id ?? null);
    }

    // a tie candidate leaving must not leave the decider picking a ghost;
    // the decider leaving must not stall the tie-break until the timer expires
    // (a departing Master already force-ends the round via wasCriticalRole, so that
    // direction needs no handling here)
    onPlayerLeft(player) {
        if (this.#finished || !this.#tieCandidates) return;

        if (player.id !== this.#deciderId) {
            this.#tieCandidates = this.#tieCandidates.filter(id => id !== player.id);

            if (this.#tieCandidates.length === 1) {
                this.finish(this.#tieCandidates[0]); // only one left standing
                return;
            } else if (this.#tieCandidates.length === 0) {
                this.finish(null);                   // defensive; see note below
                return;
            }
        }

        // re-derive rather than special-case "the decider left" -> stays in sync with
        // #pickDecider's eligibility rules, and only re-broadcasts when it actually changed
        const newDecider = this.#pickDecider(this.#tieCandidates);
        if (newDecider !== this.#deciderId) {
            this.#deciderId = newDecider;
            this.#emitTieBreak(); // tell clients who's deciding now, without restarting the clock
        }
    }

    finish(votedOutId) {
        if (this.#finished) return;
        this.#finished = true;
        clearTimeout(this.#voteTimer);
        clearTimeout(this.#tieTimer);

        const winningTeam = this.#game.resolveWinner(votedOutId);
        const insider = this.#game.insiderPlayer;

        this.#game.emit("stateChange", {
            state: "result",
            data: {
                winningTeam, // "insider" | "citizens"
                votedOutId: votedOutId ?? null,
                insiderId: insider?.id ?? null,
                insiderName: insider?.name ?? null
            }
        });
        // terminal: the game stays here until the host plays again / returns to lobby
    }

    exit() {
        clearTimeout(this.#voteTimer);
        clearTimeout(this.#tieTimer);
    }

    // a departure after finish() must not be read as a round-ending event (Finding 1)
    isRoundOver() {
        return this.#finished;
    }
}
