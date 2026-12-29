# Star Realms web: history panel design

Status: approved by the owner on 2026-12-29.

Items marked **(call)** are choices made by the author of this document. The others were decided by the project owner on 2026-12-29, in conversation or by approving the mockup.

This document only describes what changes. The designs of [1v1](2026-12-28-1v1-game-design.md) and [free-for-all](2026-12-29-free-for-all-design.md) still apply to everything else.

## 1. Intent

Players want to scroll through what happened, to understand how the game got to where it is. A log already does part of this, but it is inside the Menu window: the owner had not found it. It also hides the board, and leaves out facts that explain the position.

## 2. Goals, non-goals, anti-goals

**Goals**
- The history is one click away, and the board can still be read beside it.
- Each event says enough to explain its effect: how much, from where, because of what.
- It works the same for 2 to 6 players, on a computer screen and on a phone held sideways (850x390).

**Non-goals (call)**
- Going back to an earlier position, or showing the board as it was.
- Search, filters, export.
- Naming the cards of a player who is knocked out, or those left in hand at the end of a turn.

**Anti-goals: it fails if**
- the history tells any player something that someone watching a real table could not have seen;
- the board permanently loses space;
- a click meant to close the panel plays a card.

## 3. Approaches considered

**Where it opens**

1. **A side panel over the left of the board. Chosen by the owner.** Authority, trade and combat, and the main button stay visible. It covers your bases, Undo and the first one or two cards of the trade row while open.
2. **A centred window**, like the menu. More room for text, but it hides most of the board.
3. **A small popover with the latest turns**, leading to the full history. It covers almost as much as the side panel, and scrolling back takes a second step.

**Where the details come from (call)**

1. **The rules record them in each event. Chosen.** Every place that creates an event already knows the cause and the amounts. Saves need no change: they hold actions, and loading replays them, so existing games get the detailed history too.
2. **Compare the positions before and after each action.** The rules stay untouched, but one click can trigger several effects, so causes would be guessed. The mockup did this, and first blamed the wrong card for a discard.

## 4. The panel

```
┌ History ───────────── [Close] ┐
│ ─── Since your last turn ───  │
│ Computer              Turn 13 │  stays in view while its turn scrolls
│ Discarded Scout               │
│ Played Trade Bot  (1) (2)     │  icons: trade, combat, authority
│ Scrapped Scout from the       │
│   discard pile, with Trade Bot│
│ Bought Blob Fighter for 1 trade
│ Attacked Ana for 11  42 → 31  │  in red
│ Drew 5 cards                  │  dimmed
│ Ana                   Turn 14 │
│ Played Scout ×3  (3)          │
└───────────────────────────────┘
```

**Opening and closing**
- A "History" button sits right under "Menu", at the same size. Like Menu, it stays within reach while a choice is pending **(call)**.
- "Close", Escape or a click on the board closes the panel. That click does nothing else.
- It is a dialog like the other windows: it takes the keyboard, and gives it back once closed. The undo and redo keys are off while it is open **(call)**.
- With several people, it closes when a hand appears or goes away, as every open window does today.
- It slides in, unless the system asks for less motion.
- The log leaves the Menu window. The scrap heap takes its place there. There is only one history.

**Scrolling**
- Oldest first. It opens at "Since your last turn", or at the end when there is no such mark.
- While the computer plays, new events appear. The panel follows them only if it was already at the end; otherwise it does not move **(call)**.
- After an undo, the events taken back disappear, as today.

**Turns and lines**
- One heading per turn, with the player's name and the turn number. The first turn has one too, even before any event.
- A line does not repeat the name of the turn's player. It names anyone else: "Ben must discard a card, because of Battlecruiser".
- What a card gives is shown as icons on its line, one total per resource, including what its ally ability adds later in the turn. If the card has no line yet in that turn, such as a base played earlier, it gets one with its name.
- Identical plays in a row are merged into one line, with their number and their total: "Played Scout ×3". Plays that change authority are not merged, so that each change can be read **(call)**.
- Colour is never the only sign: an attack is also said in words, and each icon has a text for screen readers.

**Cards**
- Hovering a card's name enlarges the card, and a long press does the same on a touch screen, as on the board. The enlarged card must stay whole and must not cover the name.

**Sizes**
- 34% of the board's reference width, and never under 300 px. Text is never under 13 px.

## 5. What each event says

| Event | Today | Added |
|---|---|---|
| Attack | who, whom, amount | authority before and after |
| Authority gained | amount, card | authority before and after |
| Card acquired | card | the trade paid, or that it was free and which card allowed it |
| Card scrapped | card | from hand, discard pile, trade row or play; which card asked for it, except when a card scraps itself |
| Base destroyed | base, owner | by whom, with how much combat or which card |
| Must discard | who | because of which card, and whose |
| Others | | unchanged |

- Authority after a knock-out is shown as 0, never below.
- Which ally ability gave what is not detailed: only the total per card **(call)**.

## 6. What stays secret

- An event only says what everyone at a real table would have seen. The log is the same for all players.
- Drawn cards are counted, never named, even your own **(call)**: on a shared screen, the next player reads the same history.
- Nothing about the order of a deck, except a card openly put on top.
- Nothing about a choice until it is made, nor about an answer that has no visible effect, such as "Later".
- A scrapped or discarded card is named: it becomes public at that moment, as in the scrap heap or discard pile today.

## 7. How it is built (call)

- **Rules:** the event types in `front/src/engine/types.ts` get the new facts. The functions that create them in `zones.ts`, `effects.ts`, `choices.ts` and `actions.ts` receive the cause from their caller. The type makes the facts required, so none can be forgotten.
- **Grouping:** a new pure function turns the log into turns and lines. It holds the merging, the totals and the "Since your last turn" mark, and is tested without a screen.
- **Screen:** a new panel component replaces `GameLog`. It reuses `useDialog`, the icons and the card zoom.
- The labels that float over a card when it gives something read the same log, and must keep working.
- `SAVE_VERSION` does not change.

## 8. Tests

- **Rules:** each row of the table in section 5, including a free ship, a scrap from each of the four places, a base destroyed by combat and by a card, and a discard forced on one of several opponents.
- **Secrecy:** in whole simulated games of 2 to 6 players, no event names a card that is in a hand or a deck both before and after the action. The only exceptions are a card openly put on a deck, and one openly discarded then reshuffled at once. The existing secrecy games also open the panel.
- **Grouping:** headings, first turn, merging, totals, late ally abilities, the mark, undo.
- **Screen:** open and close in the three ways, the closing click does nothing else, keyboard focus, where it opens, following or not while the computer plays, no log left in the menu.
- **Saves:** a save made before this change opens, with the detailed history.
- **By hand, in Chrome:** 1280x720 and 850x390, with 2 and 6 players, using the demo boards. Two need a filled log.

## 9. Done when

- All of the above is in place, with the tests, type check and lint passing.
- The README and the "good to know" notes no longer say that the log is in the menu, wherever they do.
- The owner has opened the history during a real game and found what they were looking for.
