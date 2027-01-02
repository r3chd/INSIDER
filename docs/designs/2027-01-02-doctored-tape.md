# Doctored Tape

**Status:** saved for later. We are building the Insider rules in [`design.md`](../design.md) first.
Nothing here is final or tested with real players.

A different set of rules that fits the tape and spy theme, and sets the game apart from Insider. The team
still works out a secret word by asking questions, but one of them is changing the answers.

## Roles

| Role | Knows the word | Wants |
|---|---|---|
| **Operator** (public) | Yes | The team to find the word. Can't talk, chat, or vote, and only answers in Morse code |
| **Mole** (secret) | Yes | The team to fail, or to get away with it |
| **Agents** | No | To find the word, then the Mole |

## How a round plays

1. Agents and the Mole chat and take turns asking questions. Whoever asks picks another player to
   **listen in**. Everyone sees both names beside the answer.
2. The Operator answers yes, no, or can't say. The answer arrives as Morse taps, with the translation on
   screen.
3. If the Mole is one of the two people on the line, they can **flip** a yes or no as it is sent. They can do this
   up to twice a round. The first three answers are safe, and "can't say" can't be flipped.
4. The team has two **rewinds**. Everyone says which line to check, and the line with the most support
   plays back what the Operator really sent.
5. A guess goes straight to the game, so it can't be flipped. A wrong guess uses up tape.
6. Once the word is found, the game marks the flipped lines, and everyone but the Operator votes.

## Winning

- The tape runs out first: the Mole wins.
- The word is found and the Mole never flipped an answer: the team wins.
- The word is found and the Mole is voted out: the team wins.
- The word is found and the vote is tied or wrong: the Mole wins.

## Why it works this way

- **Flips happen live.** Questions build on earlier answers, so changing them at the end would be too late.
- **Two people on the line.** With anonymous flips, a careful Mole left no evidence. Now each flip narrows
  it to two people, and a second flip can expose the Mole.
- **The Mole has to flip.** Otherwise the safest plan is to do nothing.
- **Up to two flips, and the team isn't told how many.** Finding one doesn't prove the other answers are true.

Flipped and normal answers must take exactly the same time to arrive, or the timing gives the Mole away.

## To find out by playing

- Is a Mole who flips twice too easy to catch, especially in small groups? If so, allow one flip or stop
  marking the flipped lines.
- Is the word too hard to find? If so, show its category at the start.
- How long should the tape be, and how many players does it need?
