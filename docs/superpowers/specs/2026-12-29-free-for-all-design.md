# Star Realms web: free-for-all design

Status: approved by the owner on 2026-12-29.

Items marked **(call)** are choices made by the author of this document. Everything else was decided or confirmed by the project owner on 2026-12-29, or comes from the rulebook.

This document only describes what changes. The [1v1 design](2026-12-28-1v1-game-design.md) still applies to everything else, and [1v1: good to know](../../1v1-good-to-know.md) lists the traps.

## 1. Intent

The official app stops at two players. The rulebook has modes for up to six. This adds the first of them, free-for-all, for an evening when more than two people want to play, or when one person wants several opponents.

It is also the first test of a promise of the 1v1 design: a new mode must not mean rewriting the rules.

## 2. Goals, non-goals, anti-goals

**Goals**
- Free-for-all with 3 to 6 players. Each seat is a person or the computer, and at least one is a person.
- Everyone shares one screen.
- 1v1 keeps working exactly as today, including its saved games.
- The next modes (Hunter first) can be added by writing their rules, without touching the shared parts again.

**Non-goals**
- Online play, or several devices.
- Other modes, expansions, teams.
- A computer that negotiates, takes revenge or has difficulty levels.
- A summary of what happened since your last turn, beyond the existing log **(call)**.

**Anti-goals: it fails if**
- anyone sees a hand that is not theirs, whatever the mix of people and computers;
- a normal 1v1 turn takes one click more than today;
- a player is knocked out early in most games only because of where they sit.

## 3. Approaches considered

1. **A new mode beside 1v1, and one shared board. Chosen by the owner.** Each mode has its own rules; the board swaps its opponents area. The board must be split first, which touches working screens.
2. **Stretch the 1v1 rules to 2 to 6 players.** Least code now, but Hunter, Hydra and Emperor need rules of their own, so the separation would come later anyway.
3. **A separate board for free-for-all.** 1v1 cannot break, but choices, undo, saving and keyboard handling would be connected twice, and every fix made twice.

## 4. Rules

From the rulebook, page 6, "Free-For-All (3-6 Players)".

**Setup**
- A random player starts. Play goes in seat order and wraps around.
- The first player draws 3 cards, the second 4, everyone else 5.
- Everyone starts with 50 authority.
- 3 or 4 players use the 80 trade cards and 10 Explorers of 1v1. **5 or 6 players use two copies of both**: 160 trade cards and 20 Explorers. The rulebook asks for a second box from 5 players on, and we only have the Core Set. The second copy of the Explorers is a **(call)**.
  - In simulated games with one copy, the trade deck ran out in 54 of 60 six-player games and 38 of 60 five-player games.

**Combat**
- A turn's combat can be split over any number of players and bases.
- An outpost protects only its owner.
- "Target opponent discards a card" and "destroy target base" may choose any opponent still in the game. With only one opponent left, the discard does not ask who.

**Being knocked out**
- A player at 0 authority or less is out at once.
- Their hand, deck, discard pile, bases and ships go to the scrap heap. Explorers go back to the Explorer pile, as always.
- Discards they still owe are forgotten. Their turns are skipped, and nothing can target them.
- The turn of the player who knocked them out goes on, with the combat left.
- The last player in the game wins. The cards of the last one knocked out are scrapped too **(call)**: one rule, no exception.
- **Knocking someone out cannot be undone, nor anything done before it that turn (call).** Their hand and deck have just become public in the scrap heap: undoing would let a player look at them, then take the attack back. Undo works again for what is done afterwards.

**Attacks never waste combat (call).** The action offered for attacking a player sends all the combat, or just what knocks them out if that is less. This applies to 1v1 as well: the result is the same, and the loser's authority no longer shows below zero. The engine still accepts larger amounts, so that existing saves replay.

## 5. What the player sees and does

### Start screen
The two current forms stay. A third one starts a free-for-all:

```
Free-for-all     [ − ]  4 players  [ + ]
1  [Person | Computer]   Name: ________
2  [Person | Computer]   Name: ________
3  [Person | Computer]   Computer 1
4  [Person | Computer]   Computer 2
                         [ Start ]
```

- It opens with 4 players: one person, three computers **(call)**.
- The list is the turn order. Who starts is random.
- An empty name becomes "Player 2" and so on, by seat. Computers are "Computer 1", "Computer 2", and cannot be renamed. Two people with the same name get "(1)" and "(2)", as today.
- The last person cannot be switched to a computer.
- The list of unfinished games shows the mode for free-for-all and all the names. It scrolls on its own; the start screen must still fit 1280x720 and 850x390.

### Board

```
[Menu]  Bruno: hand (backs)   bases            discard | deck    Ana         38
                                                                 ▶ Bruno     44
Explorer      [ five large trade row cards ]                     Computer 1  21
                                                                 ...
your bases    [ cards played, small ]   trade  combat            you         33
              [ your hand ]                                      discard | deck
[Undo][Redo]                                                     [ MAIN BUTTON ]
```

**One opponent on display, at the top.** The others are in a list on the right, in turn order starting after you **(call)**. Each row shows the name, the authority, the number of bases, a shield when an outpost protects them, and the discards they owe. A player who is out stays in the list, greyed out and marked "Out".

- **Hovering** a row shows that player instead, in a dashed frame marked "Preview". Leaving the list brings back the one on display.
- **Clicking** a row keeps that player on display. On a touch screen, a tap does this and there is no preview.
- To attack a base, its owner must be on display, not only previewed: leaving the list ends the preview.
- A row glows red when that player, or one of their bases, can be attacked.
- With one opponent, as in 1v1, there is no list and the board looks as it does today.

**Who is on display (call)**
- On your turn: the one you last kept there, if still in the game. Otherwise the next opponent in turn order.
- While a computer plays: that computer, so that you can follow it. You can still preview and click others.
- When the one on display is knocked out: the next opponent in turn order.
- A choice made on your turn is remembered for each person, including across "Pass to…". One made while a computer plays lasts until the next player's turn.

**Choices that involve opponents (call)**
- "Destroy target base": the choice panel lays out all the bases that can be picked, each with its owner's name, the way it already lays out discarded cards. Otherwise bases of players not on display would be missed. In 1v1 they are still picked on the board.
- "Choose who discards a card": one button per opponent, with name and authority.

### The attack button
In 1v1 nothing changes: one click sends everything.

With several opponents still in the game, the button acts on the one on display:

| Situation | The button |
|---|---|
| The player on display can be attacked | "Attack Bruno" |
| After one click on it | "Send 9 to Bruno", with `− 9 +` above it |
| They cannot, but someone else can | "Pick a target", which does nothing, with a small "End turn" above it |
| Nobody can be attacked | "End turn" |

- The first click only shows the amount. **A direct second click sends it all**, so a double click is a full attack.
- `−` and `+` change the amount between 1 and the most that is useful (section 4). They may repeat when held.
- Anything else, such as Escape, Undo, another player or a card, closes the amount without sending.
- When only one opponent is left, it goes back to a single click **(call)**.
- The guard against double clicks must let this second click through, but still stop the second click of a double click on "Play all" from opening the attack, and of one on "Send" from ending the turn.

### Whose hand is shown
The rule has one sentence: **a hand is on screen only when its owner is known to be in front of it.**

- **One person in the match:** always their own view, as in 1v1 against the computer.
- **Two or more people:** "Pass to Ana" stands before each person's turn, unless Ana was the last one to confirm being there.
- **While a computer plays in such a match:** the table is shown without any hand. The hand area says "Computer 2 is playing". The last person who confirmed being there stays at the bottom, with their bases, piles and authority, so the board only turns behind a "Pass to…" screen. After resuming, when nobody has confirmed yet, it is the next person to play **(call)**.
- Resuming a match with two or more people never shows a hand before a "Pass to…" screen, even if only one of them is still in the game.

### When you are out
- One person in the match: "You are out", with "Watch" and "New game".
- Several people: the game goes on with the others. When the last person is knocked out, the same message appears, worded "Everyone is out".
- After "Watch", the computers play on without any hand on screen, until the end screen. The person at the bottom stays there.
- Leaving through "New game" keeps the match in the list. Continuing it later shows the message again.

### Log
- One new line: "Bruno is out". The scrapped cards are not listed one by one.

## 6. Computer opponents

The computer plays as today, with these changes:

- **Who to attack (call).** Someone it can knock out this turn, if any. Otherwise the player with the most authority; if tied, the next one after it in turn order. If outposts protect that player, it takes the next one in the same order. The same choice applies to discards. Today it always picks the weakest, and the first seat if tied, which is fine with one opponent but not with more. 300 games on the finished rules, with six computers each:

  | Target | First player out (median) | Who that is |
  |---|---|---|
  | The weakest (before) | round 6 | The first seat in 276 of 300 games |
  | The leader (chosen) | round 13 | Spread over all seats: 32 to 64 games each |

  (Corrected on 2026-12-29: the first version of this table came from a simulation that broke ties in turn order, which the computer did not do.)

- **Bases:** as today, all outposts it can afford, then all other bases, then the player. Within each step, those of its target come first **(call)**.
- **Explorers** are bought during its first 5 turns, not during the first 10 turns of the match.
- **Speed:** unchanged, 300 ms per action. Between two turns of the same player, simulated six-player games gave a wait of about 7.5 s, and 11 s in the slowest 5%.

In 1v1 none of this changes what the computer does, except the size of the last attack.

## 7. How it is built

### Rules of a mode
A mode is `"standard"` or `"freeForAll"`, recorded in the game state and in the match setup. `ModeRules` gets two more answers:

- how many copies of the trade deck and of the Explorers to use;
- what happens to a player who has just been knocked out.

Setup, who can be attacked, who plays next and who has won are already there. The parts that both modes share, such as skipping players who are out and what an outpost protects, move out of `standard.ts` to a common place. A mode is then only its differences, which is what Hunter will need.

`attackPlayer()` is the only way to lose authority today. The knock-out runs there, after the attack and before the winner is checked. It adds one event, `eliminated`.

### Match layer
- `createMatch()` uses the mode of its setup.
- A save without a mode is a 1v1. `SAVE_VERSION` stays 1, and existing saves still open.
- A knock-out clears the undo and redo history, as the end of a turn does.
- A new kind of view shows the table from one seat, but with every hand hidden, no legal action and no undo. The screen uses it when no hand may be shown.
- `useMatch()` decides which view to show, from who is in the match, who must act and who has confirmed being there. This decision is one pure function with its own tests, because a mistake there shows a hand.

### Board
`Board.tsx` is split before anything is added to it, with no change for the player. The hand, trade row, middle, piles, undo, menu and choices are shared. The opponents area and the main button have one version for one opponent and one for several. Which player is on display is a matter for the screen, not for the match: it is not saved and not undone. It is kept above the board, which "Pass to…" replaces.

### What stays
The engine's four operations, effects as data, the queue, the three moves of boardgame.io, undo by snapshots and saves as replayed actions do not change.

## 8. Errors

As in 1v1. In addition:
- A setup with fewer than 2 or more than 6 seats, no person, or a number of seats that does not fit its mode is refused when the match is created. A save with such a setup shows "Can't be opened".
- If a computer fails, its fallback ends its own turn, and the next player goes on.

## 9. Testing

- **Rules:** one test per point of section 4: hand sizes, decks, splitting combat, each place the cards of a knocked-out player leave, turns skipped, discards forgotten, no undo past a knock-out, the winner.
- **Whole games:** at least 50 seeded games for each of 3, 4, 5 and 6 players, computer against computer. All finish. After every action, each card is in exactly one place (120, 130, 230 and 240 cards), nobody who is out acts or is targeted, and no view shows a hidden card.
- **Fairness:** in 100 six-computer games, no seat, and no place in turn order, is the first one out more than a third of the time.
- **Strength:** one computer among three random players wins at least 75 of 100 games.
- **1v1 is unchanged:** all existing tests pass. Only those that check the amount of a last attack may change.
- **Saves:** a save made by the current version opens. A free-for-all saved and resumed at any point continues identically.
- **Secrecy on screen:** for every mix of people and computers with 3 players, and for some with 6, play until someone is out and check after every action that no card of an absent person's hand is in the page.
- **Screen:** preview, display, the attack button in each situation of its table, double clicks and held keys on it, choices across opponents, "Watch".
- **By hand in a browser:** a full six-player game on the production build, the layout with 3 and 6 players at 1280x720 and 850x390, with many bases on display.

The simulated figures in this document came from the 1v1 engine with more seats, without scrapping the cards of players who are out. The tests above replace them.

## 10. Done when

- 3 to 6 players, in any mix with at least one person, can finish a game on one screen.
- No mix of people and computers ever shows the wrong hand.
- A turn without choices takes at most 4 clicks: Play all, Attack, Send, End turn. In 1v1 it is still 3.
- All tests pass, with the type check and lint.
- The owner has played one game with computers only as opponents, and one with at least two people.

## 11. Left to the builder

File names, component structure, exact types, styling within the current look, the order of work, and how the preview is drawn. One trap found in the mockup: redrawing the opponent on display while the mouse moves towards it loses the click, so only redraw when another player appears.

## 12. After this

Hunter is the natural next mode. The 1v1 game's own open checks (a full game by a person, a real phone) are not part of this work, but the phone check matters more with six players.
