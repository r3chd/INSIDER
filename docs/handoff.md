# Handoff

What the next person or AI session needs to know before starting. Rewrite this file at the end of
each phase. It describes the present, and [`journey.md`](journey.md) holds the history.

**Last updated:** 2027-01-02, during phase 2.

## Read first

1. [`AGENTS.md`](../AGENTS.md): commands, architecture rules, and Git workflow
2. [`design.md`](design.md): the game's rules, architecture, and build order
3. This file

## Where things stand

| Phase | Status | Target |
|---|---|---|
| 1. Setup | Built and reviewed. **Not online yet**, see below | 4 January |
| 2. Design | Look chosen, components not built | 7 January |
| 3. Rooms | [Plan](plans/2027-01-02-rooms.md) written, waiting for review | 10 January |
| 4. Core game | Not started | 14 January, playable |
| 5. The Tape | Not started | 20 January |
| 6. Release | Not started | 24 January |

If time runs short, The Tape moves to after the release. Tests and reconnection don't.

## Finish phase 1

- [ ] Open a PR from `feat/deploy` into **`develop`**, not `main`, and merge it once CI passes.
- [ ] On Render, choose **New > Blueprint**, pick this repository and the `develop` branch. It should
      show one free service named `party-game` in Singapore. The region can't be changed later.
- [ ] In the deploy log, check that Node is version 26.
- [ ] Open the live address on a laptop, and on a phone using mobile data. Both should say "Connected".
- [ ] Add the address to `README.md`. Merging that PR also proves that automatic deploys work.
- [ ] In the same PR, tick off the phase 1 plan and remove its line asking for one approval.

## Phase 2: design

Done when both of us have approved the look and the basic components exist in `client/`.

The look is written down in [Look and motion](designs/2027-01-02-look-and-motion.md), with two pages to
open in a browser. It is what we build from for now. Only one of us has confirmed it so far, and work on
rooms doesn't need to wait for the other.

1. Get the second approval, and agree on a name for the game.
2. Build the basic components in React and Tailwind: button, panel, card, text field, timer.

**Already decided**

- The first release uses the Insider rules in section 3 of the design doc. A different set of rules,
  [Doctored Tape](designs/2027-01-02-doctored-tape.md), is saved for later. Don't build it yet.
- Clean pixel art with a light CRT effect, in black, white, and red only, with minimal symbols. It should
  appeal to a broad audience, so nothing childish. Take the pixel and CRT feel from Balatro, not its
  colours.
- Blackout (white on black) is the base, using the second draft's layout, not the one from our own sketch.
- It is built around a tape: a cassette as the timer, and questions on a strip of tape. The cassette is
  see-through, with a digital display, and its tape winds from one reel to the other as time runs out.
  Keep it minimal.
- The Insider's symbol is an eyeball, for now.
- The fonts are Jersey 20 for titles and IBM Plex Mono for text.
- Players draw themselves on a 16 by 16 canvas, over a grey figure as a guide. The rules are in section 3
  of the design doc.
- Animations are chosen, except the one into the vote. Build them last, after the screens work.
- Draw our own symbols and card backs. Don't copy Insider's or Balatro's artwork.
- CRT effects stay light behind text. Save the strong ones for titles and reveals.
- The fixed requirements in section 8 of the design doc: computers and phones, keyboard use, readable
  contrast, never colour alone, and reduced motion.

**Inspiration.** Only links, because the images belong to other people and this repository is public.

| Source | What we take from it |
|---|---|
| [Insider by Oink Games](https://oinkgames.com/de/games/analog/insider/) | Few colours, black role cards with one bold symbol, patterned card backs, an hourglass |
| [Balatro](https://www.polygon.com/reviews/24084564/balatro-review-poker-game-deck-building-roguelite) | Chunky pixel type and panels, cards as the main objects. Not its colours or swirl |
| [CRT Display FX](https://www.instagram.com/p/DUyWfLfAEjl/) | Glowing pixel titles with a slight curve and colour shift |

## Keep in mind for phase 3

- Render runs the old and new servers together for about a minute during a deploy. Friends joining in
  that minute could land on different servers. The plan's answer is in its decision 6.
- No test covers losing a connection that was already open. Add one with the reconnect work.

## Easy to trip over

- PRs 1 to 3 went into `main` by mistake. Always check that the base is `develop`.
- `npm run lint` fails if an old `.next/` folder is still in your clone. Delete the folder.
- `npm test` needs Node 26. Run `nvm use` in each new terminal.
