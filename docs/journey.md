# Development journey

How this game went from a rules document to what it is now: what we built, what it looked like, and
why we made the choices we did. It has a new section at the end of every phase.

The early versions were never screenshotted at the time. Every picture of them here was taken on
1 January 2027 by checking out the original commit and running it, so they show exactly what the code
did on that date. The player names are made up.

| When | What happened |
|---|---|
| December 2025 | Rules, a sketch, and a first page that could count players |
| February 2026 | Rooms, roles, words, timers, and the first look |
| March to June 2026 | Voting, and the first complete round |
| July to August 2026 | Disconnects, the Follower, and automated tests |
| December 2026 | The decision to start again |
| January 2027 | Rewrite phase 1: a new foundation |

## Part 1: the first version

### December 2025: a rules document and a sketch

The project began on 4 December 2025 with a written description of the party game Insider: the roles,
the phases, who wins, and what happens in a tie. The same day we drew the whole game as a set of
screens.

![Hand-drawn sketch of every screen, from the homepage to voting and the Insider reveal](journey/2025-12-sketch.png)

*The original sketch, drawn in Excalidraw.*

Much of it survived. The eye logo, the narrow centre column, the player cards in a grid, the timer
running down both sides, and a screen that turns red at the reveal were all there on day one. So was a
button that says "I've asked my question", which assumed that everyone was already talking out loud.

The first code followed on 7 December: plain HTML, Express, and Socket.IO. It could count connected
players and little else. Within a week we had moved the page to React and Next.js so that we could
build it from components.

![Three early pages: a plain page that says hm, a grey menu, and a bright cyan debug page](journey/2025-12-first-pages.png)

*Left: the first page that ran, 7 December. Middle: the menu, 27 December. Right: what you saw after
creating a room, including the heading "Why does this show".*

**Decisions from this time**

- **The server is in charge.** The rules document already said that the server keeps roles secret and
  controls the timers. That has never changed.
- **Socket.IO for live updates.** Every player has to see the same thing at the same moment.
- **Rooms with a short code.** No accounts and no matchmaking.

### February 2026: it starts to look like a game

In one week the menu got its eye logo, a dark theme, and diagonal stripes. The lobby went from blue
pills to a framed list with a crown for the host.

![The dark menu with an eye logo, a lobby of blue pills, then a lobby of framed grey rows](journey/2026-02-logo-and-lobby.png)

*Left and middle: 5 February. Right: 7 February.*

Then came the game itself: role assignment, three random words for the Master to choose from, and a
timer. It did not all work the first time.

![Two role screens: one shows a broken name placeholder, the other says DEBUG message above three words](journey/2026-02-roles.png)

*13 February. The Insider is told that "{{}}" is choosing a word, and the Master gets a "DEBUG
message".*

**Decisions from this time**

- **One class for each phase.** Setup, guessing, reveal, and voting each became a state object that
  starts its own timer and hands over to the next.
- **Words live in a text file,** so adding one needs no code.

### March to June 2026: a complete round

Player rows became cards: name at the top, icon in the middle, role at the bottom. Cards suited the
game, since you click one to vote for that person.

![A grid of grey player cards, with the current guesser highlighted](journey/2026-04-cards.png)

*20 April. Ben's card is brighter because it is his turn to ask.*

On 10 March a commit message read "I DISLIKE the current code and i am going to overhaul it". The next
day the separate lobby and room code was gone, folded into the game itself. Voting arrived in April.
On 25 June the last piece went in: a vote could be resolved, a winner shown, and another round
started. It was the first time the game could be played from beginning to end.

### July to August 2026: making it hold together

Playing with real connections showed what happens when somebody leaves. Rounds stalled, the next round
crashed, and players got no explanation. Most of this stretch went into fixing that, with a written
design first and tests alongside.

| Problem | What we did |
|---|---|
| The next round crashed after anyone left | Track the Master by player instead of by position in a list |
| Guessing froze when the active guesser left | Pass the turn on straight away |
| Rounds ended with no reason given | Tell everyone who left and why it ended the round |
| The Master decided every tie | Let the player who guessed the word decide, when that is fair |

The Follower role was also added for groups of four or more. By the end there were 72 passing tests.

### Where the first version finished

![Four screens of a full round: choosing a word, asking questions, voting, and the result](journey/2026-12-old-version-round.png)

*One full round on the final old version, tagged `v1-legacy`. From left to right: the Master picks a
word, the Insider's view during questions, voting, and the result.*

It worked, and it also shows why we stopped. Text overlaps the cards behind it, the page runs off the
bottom of its own background, the host is offered "kick player?" in the middle of a vote, and the
lobby status reads "not assigned".

## Part 2: starting again

### December 2026: the decision

Three things pushed us to rewrite rather than repair:

1. **The look.** We didn't like it, and small fixes weren't going to change that.
2. **The code.** Rules, timers, and sockets were tangled together, so each new role or rule touched
   many files.
3. **Our own game.** We wanted mechanics that Insider doesn't have.

The old version stays at the tag [`v1-legacy`](../../../tree/v1-legacy), to refer to and not to copy.

**What we changed, and why**

| | First version | Rewrite | Why |
|---|---|---|---|
| Client | Next.js | React + Vite | A live game gains little from server rendering |
| Language | JavaScript | TypeScript | Mistakes between client and server show up before running |
| Rules | Inside classes that also ran timers and sockets | Plain functions in `shared/` | They can be tested without a server |
| Secrets | Filtered wherever a message was sent | Filtered in one function | There is only one place to get wrong |
| Identity | The socket connection | A player ID with a private token | Refreshing shouldn't cost you your seat |
| Questions | Asked out loud | Typed in the game | It works without a call, and leaves a record |
| Branches | Everything on `main` | `develop`, with a PR for each change | Two people can work without breaking each other |

```mermaid
flowchart LR
  A[Player's browser<br/>client/] -- action --> B[Server<br/>server/]
  B -- applyAction --> C[Rules<br/>shared/]
  C -- viewFor --> B
  B -- only what this player may see --> A
```

*Every action goes to the server, which applies the rules and sends each player their own view.*

The mechanic that sets our game apart is **The Tape**. Typed questions mean that the game can keep a
full record of who asked what, and it is played back while everyone votes. You argue over evidence,
not memory.

### Phase 1: setup (January 2027)

Phase 1 was everything needed before building a game, and no game.

![A plain white page that says Party game, 3 to 8 players, Connected](journey/2027-01-rewrite-connected.png)

*The rewrite's first page, 1 January 2027. It looks a lot like the first page from December 2025.*

The difference is what sits behind it. The page shows the real state of its connection and recovers by
itself when the server restarts. Every change is type checked, linted, and tested, in a real browser
as well, before it can be merged.

**Software decisions**

- **Three packages in one repository:** `client`, `server`, and `shared`, so both sides use the same
  rules and types.
- **No build step for the server.** Node 26 runs TypeScript directly.
- **One server for everything.** It serves the page and the live connection from one address.
- **Render, in Singapore,** the closest region it offers to Oceania, where most of our players are.
- **Checks are required, and approval isn't.** Each of us can keep moving at our own pace.

**Interface decisions**

- **Pixel art with CRT effects,** to be worked out in phase 2.
- **Phones first,** because that is what people have in their hands at a party.

**Still open when this was written:** the settings for putting the app online were ready, but it had
not been deployed yet.

### Phase 2: design (in progress)

Before writing any game code, we are drawing every screen.

![Four blue and red pixel screens: home, asking, voting, and the Insider caught, with animal characters](journey/2027-01-draft-1.png)

*First draft, 1 January 2027.*

The first draft leaned on Balatro: a swirling blue table, orange-red and gold, chunky buttons, and
animal characters. It was a good start, but the colours were too close to Balatro's, and the animals
made a game about careful questions look like a children's game.

![Three looks side by side: white on black, black on red, and black on white, each with a home and a voting screen](journey/2027-01-draft-2.png)

*Second draft, 1 January 2027: Blackout, Red box, and Print.*

The second draft went back to what we like about the physical Insider: black, white, one red, and one
plain symbol per card. Pixel art and a light CRT effect make it ours.

![Three designs with the same layout: red walls, white on black, and black on red, each asking a question and catching the Insider](journey/2027-01-draft-3.png)

*Third draft, 1 January 2027: Red walls, Blackout, and Red box, all in our own layout.*

Blackout and Red box were the favourites. The third draft puts them into a layout we had sketched long
before the rewrite: a centre column between two walls, two rows of four player cards, one action bar
along the bottom, and a timer running down the side. It also adds a third design, Red walls, which mixes
the two and turns the walls themselves into the timer.

![Four screens in black, white and red: a cassette with eyes for reels, questions on a strip of tape, a line-up of suspects, and a booking photo of the Insider](journey/2027-01-draft-4.png)

*Fourth draft, 1 January 2027: Blackout, built around the tape.*

We went back to Blackout from the second draft. It was the best of them, but it was mostly thin outlined
boxes. In the fourth draft, the parts of the game look like real things. The timer is a cassette whose
tape winds from one reel to the other. Questions are recorded on the strip of tape that comes out of it.
Players stand in a line-up, buttons are tape deck keys, and the Insider gets a booking photo.

![Four simpler screens: an outlined cassette with two reels, a list of questions, plain white figures, and the Insider caught](journey/2027-01-draft-5.png)

*Fifth draft, 1 January 2027: Blackout, simplified.*

The tape idea worked, but the drawings had too much in them. The fifth draft takes out the shading, the
dots, and the sound waves beside each question. The cassette is an outline, a label, and two reels.
Players are now 16 by 16 pixels in at most three colours, which is small enough for us to draw them
ourselves, so the draft includes a drawing tool that shows our own players on every screen.

![Four screens: a cassette with a digital display and eyes for reels, a canvas for drawing yourself, asking a question, and voting](journey/2027-01-draft-6.png)

*Sixth draft, 1 January 2027: a digital tape, and players who draw themselves.*

The drawing tool turned out to be more fun than any set of characters we could pick, so it became part of
the game. Everyone draws themselves before the lobby, over a grey figure that shows where a person could
go. The cassette had become too plain, so the sixth draft compares four new ones with a proper display.
The word "Questions" on its label is now a small red light that says "Ask" or "Vote".

![Four screens: the title screen with a digital, a see-through and a slim cassette, each with eyeballs for reels, and the Insider's role card](journey/2027-01-draft-7.png)

*Seventh draft, 1 January 2027: the last three tapes, and eyes that look like eyes.*

Three tapes were left, and each had one thing wrong with it. Digital was dull, so its screen now shows the
round as a sound wave. See-through didn't look see-through, so you can now see its chip, cable, and rollers
behind the plastic. Slim looked lost on the title screen, so it has a full-size version there. The
Insider's keyhole symbol looked like an exclamation mark, so this draft tries an eyeball and three other
spy symbols instead.

![Four screens: the title screen with a simpler see-through cassette, the Insider's card with an eyeball, asking a question, and voting](journey/2027-01-draft-8.png)

*Eighth draft, 1 January 2027: one see-through tape.*

See-through won because it has real tape inside it, which gives us something to animate: one reel empties,
the other fills, and the smaller reel turns faster. The eighth draft removes the parts that didn't help,
such as the screws, the inner frame, and the rings around the reels. It also has the first movement test,
which runs a five-minute round in twelve seconds.

![Eight screens, four on a computer and four on a phone, including a role card pegged to a line of red tape](journey/2027-01-draft-9.png)

*The design we chose, 2 January 2027: the same look on a computer and a phone, joined by one piece of tape.*

The last draft was about movement. The first transitions were ordinary fades and zooms, and they felt
disconnected. The ones that worked treated the tape as a real object with weight, so that became the rule:
if a transition uses tape, the tape has to come out of the cassette. Your role card hangs from it, it
snaps straight when somebody finds the word, and it wraps around the Insider until the screen is red.

This draft also gave computers their own layout. Until then, most screens had been drawn for a phone.

We also looked at changing the rules, and saved one idea, [Doctored Tape](designs/2027-01-02-doctored-tape.md),
for later. The first release keeps the rules we already had, so that we can finish it.

**Interface decisions so far**

- **Black, white, and red only,** so that it appeals to a broad audience.
- **Blackout,** the white on black look, as the base.
- **Players draw themselves,** in 16 by 16 pixels. Anyone who skips it gets a plain figure with their
  initial.
- **A see-through tape as the theme and the timer,** drawn with as few shapes as possible.
- **An eyeball for the Insider,** for now.
- **A light CRT effect,** chosen over none and strong.
- **Computers and phones matter equally.** Phase 1 said phones first, but every screen now gets both
  layouts.
- **One piece of tape** joins the screens together.
