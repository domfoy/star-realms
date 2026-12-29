# Free-for-all: good to know

What we learned while building free-for-all (3 to 6 players on one screen, 2026-12-29), and that is not obvious from
reading the code. The intended behaviour is in the [design](superpowers/specs/2026-12-29-free-for-all-design.md), the
commands and manual checks are in the [README](../front/README.md). What also applies to 1v1, and how to add another
mode, is in [1v1: good to know](1v1-good-to-know.md). The history panel has [its own notes](good-to-know-history.md).

Contents:

1. [Still to check](#1-still-to-check)
2. [Rules that are easy to get wrong](#2-rules-that-are-easy-to-get-wrong)
3. [Whose hand is on screen](#3-whose-hand-is-on-screen)
4. [The board with several opponents](#4-the-board-with-several-opponents)
5. [Clicks and keyboard](#5-clicks-and-keyboard)
6. [The computers](#6-the-computers)
7. [Saves and undo](#7-saves-and-undo)
8. [Testing](#8-testing)
9. [Small things left as they are](#9-small-things-left-as-they-are)

## 1. Still to check

- **The owner has not played it yet**: one game against computers only, and one with at least two people. This is the
  last "done when" item of the design.
- **The owner has not used the history in a real game yet**, in 1v1 or free-for-all: open it, and see if it has what you
  were looking for. This is the last "done when" item of
  [its design](superpowers/specs/2026-12-29-history-panel-design.md).
- **It has not been seen on a real phone.** It matters more than in 1v1: six players leave very little free space.
- **Nobody has seen a person win in a browser.** The scripts that played full games there always lost.

## 2. Rules that are easy to get wrong

- **5 or 6 players use two boxes**: 160 trade cards and 20 Explorers. With one box, the trade deck ran out in 54 of 60
  simulated games of six. Doubling the Explorers is our choice, the rulebook does not say it.
- **The first player draws 3 cards, the second 4, the others 5**, in turn order from whoever starts, not by seat.
- **An outpost protects only its owner.** The other opponents can still be attacked.
- **A player who is knocked out loses every card to the scrap heap**, and Explorers go back to their pile. So a card is
  always in exactly one place, and the tests count them.
- **A player who is out stays in `players` and in the list.** Use `isOut()`. Do not count `players` to know who is left.
- **The attack that is offered never wastes combat**: all of it, or what knocks the player out if that is less. The
  engine still accepts more, so that older saves can be replayed.

## 3. Whose hand is on screen

The rule: a hand is shown only when its owner is known to be in front of the screen.

- **Only `whatToShow()` in [shown.ts](../front/src/match/shown.ts) decides.** Nothing else may get round it.
- **Hiding the hand is not enough.** A choice or a legal action can name its cards, so `withoutHands()` removes them too.
- **The board is remounted when a hand appears or goes away** (its `key` in [App.tsx](../front/src/ui/App.tsx)).
  Without that, an enlarged card of the hand stayed in the page for a moment after the turn. So an open menu closes
  then, and what must survive, such as the opponent on display, is kept above the board.
- **Views arrive one seat after the other.** [useMatch.ts](../front/src/match/useMatch.ts) waits for all of them, or
  two positions would mix.
- **What counts is how many people the match has, not how many are left.** With one, there is never a "Pass to…" screen.
  With two or more, no hand shows while a computer plays, even once a single person is still in the game.
- **Who is present is not saved.** A resumed game with several people starts without any hand on screen.

## 4. The board with several opponents

- **Two different questions decide what you see.** The list and the panel of bases depend on how many players the match
  has (`hasSeveralOpponents()`), so they stay to the end. The two-click attack depends on how many opponents are left,
  so it goes back to one click with the last one.
- **Only the bases of the opponent on display are on the table.** Anything that lets a player pick a base must also show
  those of the others, as [ChoicePanel.tsx](../front/src/ui/ChoicePanel.tsx) does for "Destroy target base".
- **The preview is for a mouse only.** A finger also "enters" a row, but never leaves it. The button and the attacks
  always act on the opponent on display, never on the one previewed.
- **Do not redraw the opponent on display while the mouse moves over the list.** The click would be lost. The top row
  has a `key` per player for this.
- **There is almost no free space.** "This game is not being saved" sits in the only gap, one line high, between the
  played cards and the hand. Its position in [App.css](../front/src/ui/App.css) repeats sizes of the board, so check it
  after any change of the layout.
- **That message moves with `:has()`**, which needs Chrome 105, Safari 15.4 or Firefox 121. In an older browser it can
  cover part of a choice panel.
- **Names can have 20 wide letters.** Look at `/demo.html?board=sixCrowded` after any change of the layout.

## 5. Clicks and keyboard

- **The second click on "Attack …" is let through on purpose**, so that a double click is a full attack. The guard in
  [useSendOnce.ts](../front/src/ui/useSendOnce.ts) still stops the second click of a double click on "Play all" from
  opening the attack, and the one on "Send" from ending the turn.
- **The amount belongs to one position and one opponent.** It is forgotten as soon as either changes. Otherwise an undo
  could leave an amount that is no longer possible.
- **Never remember that the keyboard "was on the main button".** An earlier version did, and ended a turn by accident:
  1. The player pressed Enter on "Play all". The button became "Pick a target", which was disabled, so the focus could
     not go there. The note stayed.
  2. They destroyed a base with Enter. The base went away, and so did the focus.
  3. The old note sent the focus to the main button, now "End turn". The next Enter ended the turn.

  [MainArea.tsx](../front/src/ui/MainArea.tsx) now looks where the focus is just before each change instead.
- **A disabled button loses the focus in Chrome, but not in the unit tests.** "Pick a target", `−` and `+` use
  `aria-disabled` for this. Check such a change with real keys in a browser.

## 6. The computers

- **They attack someone they can knock out, otherwise the player with the most authority.** If tied, it is the next one
  after them in turn order.
- **Attacking the weakest player, as the computer did before, made games unfair.** In 300 games of six computers each:

  | Target | First player out (median) | Who it was |
  |---|---|---|
  | The weakest | round 6 | the first seat, in 276 games |
  | The leader | round 13 | every seat, 32 to 64 games each |

- **Count unfairness by seat, not only by place in turn order.** Who starts is random, so turn order alone hid it.
- **One computer against three random players won 95 of 100 games.** The test asks for 75.
- **The wait between two of your turns** was about 7.5 s in simulated games of six, and 11 s in the slowest 5%.
- **When every person is out, the computers wait** until someone presses "Watch".

## 7. Saves and undo

- **Undo stops at a knock-out**, as at the end of a turn. The loser's hand and deck have just become public: undoing
  would let a player look at them, then take the attack back.
- **A save records its mode.** One without a mode is a 1v1. One with three seats and no mode is refused.
- **`setupProblem()` in [match.ts](../front/src/match/match.ts) refuses an impossible match**: a wrong number of seats
  for the mode, or no person. It checks new games and saves alike.
- **Size is not a concern.** Three games of six computers took 546 to 671 actions, 30 to 38 KB per save, and about 0.1 s
  at most to replay.

## 8. Testing

- **The secrecy test plays ten mixes of people and computers on the real screen**, until someone is out and 30 actions
  more: [secrecy.test.tsx](../front/test/ui/secrecy.test.tsx) and
  [secrecy-people.test.tsx](../front/test/ui/secrecy-people.test.tsx). Run it after any change of the screens.
- **It looks at the page after each React commit** (`onCommit` of `openApp()`). A `MutationObserver` misses a card that
  stays too long, since nothing changes.
- **A test like this must prove that it looked at something.** It fails if it never saw a hand, a "Pass to…" screen or a
  computer's turn. We also broke the rule on purpose, and the five mixes with several people and a computer failed.
- **It is slow.** The whole suite takes 70 to 90 s, mostly because of these games, above all `hhhhhh`. They are in two
  files because Vitest runs files side by side.
- **A time limit does nothing on a synchronous test** in Vitest 1.6: a 64 s test with a limit of 60 s passes.
- **`npm test` stays in watch mode.** Use `npx vitest run` for a single run.
- **1v1 was compared with its old version** when the rules were split. 300 random games replayed on both, 122,293
  actions, gave no difference.

## 9. Small things left as they are

- A person who types "Computer 1" as their name also changes the computer's name, to "Computer 1 (2)" for seat 2.
- "Against the computer" takes two lines on the start screen at 850x390.
- "Computer 3 is playing" stays visible behind "You are out".
- An open menu also closes when a hand comes back, which is only needed when one goes away.
- `useMatch.ts` counts the views it receives. Checking whose they are would be safer.
- The styles of the start form are in two files, `FreeForAllForm.css` and `StartScreen.css`.
- In the tests: card quantities with two boxes are only checked as totals, and the check that undo goes "no further"
  after a reload is loose.
