import { GameState } from "./GameState.js";
import { TIMERS } from "../../components/constants/gameParam.js";

export class GuessingState extends GameState {

    #game;
    #duration = TIMERS.GUESSING;
    #activeGuesserId = null;
    #previousGuesserId = null;
    #wordFound = false;
    #timerExpirationRun = false;
    #timer;
    #masterSocket;
    #onWordFound;
    #activeSocket;
    #onNextTurn;

    constructor(game) {
        super();
        this.#game = game;
    }

    enter() {
        console.log("entering guessing state");
        const startTime = Date.now();
        // the client drives every phase off a single "stateChange" switch
        this.#game.emit("stateChange", {
            state: "guessing",
            data: {
                startTime: startTime,
                endTime: startTime + this.#duration
            }
        });

        this.#timer = setTimeout(() => {
            this.handleTimerExpired();
        }, this.#duration);

        this.#masterSocket = this.#game.masterPlayer.socket;
        this.#onWordFound = () => {
            this.#wordFound = true;
            this.#game.guesserId = this.#activeGuesserId; // FR-24: whoever holds the turn just guessed right
            this.handleTimerExpired();
        };
        this.#masterSocket.once("wordFound", this.#onWordFound);

        this.#passTurnTo(this.#nextEligible(null));

        this.#game.emitToPlayer(this.#game.masterPlayer.id, "showGuessButton", {
            text: "They've got it!",
            master: true
        });
    }

    // live read of the roster: next non-Master player after `afterId`, wrapping.
    // null when nobody is eligible (everyone but the Master has left).
    #nextEligible(afterId) {
        const eligible = [...this.#game.players.values()]
            .filter(p => p.id !== this.#game.masterPlayer?.id);
        if (eligible.length === 0) return null;

        const i = eligible.findIndex(p => p.id === afterId); // -1 wraps to index 0
        return eligible[(i + 1) % eligible.length];
    }

    #passTurnTo(player) {
        if (!player) return;
        this.#previousGuesserId = this.#activeGuesserId;
        this.#activeGuesserId = player.id;

        // TEMP may need some kind of check to authorise who is clicking the button
        // otherwise game could be manipulated.
        this.#game.emitToPlayer(player.id, "showGuessButton", {
            text: "OK ITS ON ITS UP TO YOU",
            master: false
        });
        this.#game.emit("showGuesser", player.id);

        this.#activeSocket = player.socket;
        this.#onNextTurn = () => {
            this.#passTurnTo(this.#nextEligible(this.#activeGuesserId));
        };
        this.#activeSocket.once("nextTurn", this.#onNextTurn);
    }

    // only matters if the leaver held the turn: their "nextTurn" handler died with
    // their socket, so nothing else would ever advance the round
    onPlayerLeft(player) {
        if (player.id !== this.#activeGuesserId) return;

        // resume from the player before them so the turn order is preserved
        const next = this.#nextEligible(this.#previousGuesserId);
        if (!next) return; // round is about to be reset by shouldEndRound
        this.#passTurnTo(next);
    }

    handleTimerExpired() {
        if (this.#timerExpirationRun) return;
        this.#timerExpirationRun = true;

        this.#game.wordFound = this.#wordFound;
        this.#game.nextState();
        console.log("GOING TO REVEAL STATE");
    }

    exit() {
        // stop the round timer from firing after we've moved on, and drop the listeners
        // we registered so they can't fire late against this stale instance in a later
        // round (e.g. a dangling nextTurn firing #passTurnTo and broadcasting showGuesser
        // into whatever phase the room has since moved on to)
        clearTimeout(this.#timer);
        this.#masterSocket?.off("wordFound", this.#onWordFound);
        this.#activeSocket?.off("nextTurn", this.#onNextTurn);
    }
}
