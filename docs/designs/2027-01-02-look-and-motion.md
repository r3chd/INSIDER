# Look and motion

The design we are building from, chosen on 2 January 2027. Small changes are expected, so colours,
fonts, and spacing should live in one place in the code.

![Eight screens: lobby, questions, vote, and caught on a computer, then title, role, questions, and vote on a phone](../journey/2027-01-draft-9.png)

## The two reference pages

Download these and open them in a browser. They are drafts to look at, not code to copy into the app.

| Page | Use it for |
|---|---|
| [`game-and-motion.html`](screens/game-and-motion.html) | The seven main screens on a computer and a phone, and how each one changes into the next |
| [`all-screens.html`](screens/all-screens.html) | The screens missing from the first page: drawing yourself, picking the word, answering, ties, the Insider escaping, running out of tape, and losing connection |

Where they disagree, `game-and-motion.html` is newer and wins. "On Tape" is a stand-in name, and the
player names and words are samples.

## Colours

| Name | Value | Use |
|---|---|---|
| Black | `#0a0a0b` | Background |
| White | `#f4f4f2` | Text, lines, figures, and the selected item |
| Red | `#dd2c1c` | The main button, the tape, and the selected name |
| Bright red | `#e6321f` | Full background, only when the Insider is caught |
| Soft white | `#b4b4b6` | Less important text |
| Grey | `#8a8a8d` | Borders |
| Dark greys | `#161618`, `#1e1e21`, `#2c2c30` | Tape strip, text fields, and plain buttons |

Red on black has a contrast of 4.2 to 1, which is too low for small text. Use it for shapes and large
titles. White on red is 4.7 to 1, which is fine.

## Type and texture

- **Jersey 20** for titles, buttons, and the cassette display. **IBM Plex Mono**, medium weight, for
  everything else.
- Titles have a slight red and blue edge. The whole screen has faint scan lines and darker corners.
- Square corners everywhere. Drawings are made of whole pixels and are never smoothed.

## Parts to build

| Part | Notes |
|---|---|
| Button | Looks like a tape deck key and moves down when pressed. Red for the main action, white for a secondary one, dark for the rest |
| Text field | Dark, with a thick white line underneath |
| Cassette | The timer. Shows the time and a red label. Its tape winds from left to right. Its reels are eyes on the title screen |
| Tape strip | The list of questions. New ones arrive at the red line |
| Answer | Yes, No, Unsure, and That's it. Each has its own symbol and border, so colour isn't the only clue |
| Line-up | Players standing on a white line, with a name and a short note below |
| Player picture | 16 by 16 pixels, or the plain figure with an initial |
| Role card | Black, with one white symbol. Hangs from the tape, and shows only while held |
| Turn meter | A bar that empties, with the seconds written beside it |

## Layout

Every screen is designed for both a computer and a phone. Neither is an afterthought.

- **Computer:** the cassette and questions stay on the left. The players and the current action are on
  the right.
- **Phone:** one column, with the main button at the bottom.

## Motion

One reel of tape runs through the whole game. **When a transition uses tape, the tape leaves the
cassette,** so its reels shrink. They fill again when it returns. Tape never just fades away.

| Moment | Transition |
|---|---|
| Entering the room | One take: whatever is on both screens travels to its new place |
| Getting a role | Hung out to dry: the card slides in on the tape and stays hanging there |
| Starting the questions | Wound back in: the tape returns to the cassette, then everything starts |
| The word is found | Pulled tight: loose tape snaps straight and becomes the recording |
| Starting the vote | One take for now. The page has three others to compare |
| Catching the Insider | Wrapped until it's red: the tape winds round them and fills the screen |
| Back to the lobby | One take |

With reduced motion turned on, every transition becomes a short fade.

Build the screens first and the motion last. A transition must never delay the game: the server's timers
don't wait for it.

## Still open

- The name of the game
- The transition into the vote
- Whether the eyeball stays as the Insider's symbol
