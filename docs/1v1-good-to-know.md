# 1v1: good to know

What we learned while building the 1v1 game (merged into `main` at `312e9f5`, 2026-12-28), then free-for-all, and that is
not obvious from reading the code. The intended behaviour is in the designs of
[1v1](superpowers/specs/2026-12-28-1v1-game-design.md) and
[free-for-all](superpowers/specs/2026-12-29-free-for-all-design.md), the commands and manual checks are in the
[README](../front/README.md).

Contents:

1. [Still to check](#1-still-to-check)
2. [Traps](#2-traps)
3. [Rules that are easy to get wrong](#3-rules-that-are-easy-to-get-wrong)
4. [The computer opponent](#4-the-computer-opponent)
5. [Adding a mode](#5-adding-a-mode)
6. [Before playing online](#6-before-playing-online)
7. [Known limits](#7-known-limits)
8. [How it was tested](#8-how-it-was-tested)

## 1. Still to check

- **A person has not yet played a full game of each kind of 1v1**, two people and against the computer. This is the
  last "done when" item of its design. A script played full games in Chrome, but lost every one it played against the
  computer.
- **The owner has not yet played free-for-all**: one game against computers only, and one with at least two people.
- **The phone layout has not been seen on a real phone.** The board is sized from the visible height (`dvh`), so that the
  hand does not cover the played cards while the address bar is showing. Chrome on a computer cannot fully imitate this.

## 2. Traps

### boardgame.io

- **Passing unit tests do not prove that the game works in a browser.** Node loads boardgame.io's development build,
  browsers load the minified one. At one point every move failed in the browser while all tests passed.
  - Cause: we read boardgame.io's drafts with `current` from our own copy of immer. That cannot read drafts made by the
    minified immer inside boardgame.io.
  - Now: [game.ts](../front/src/match/game.ts) copies the match through JSON, and
    [production.test.ts](../front/test/match/production.test.ts) loads the production build. Do not bring back `immer` there.
  - So the match must stay plain JSON: no `Map`, `Set`, `Date`, class or function in the state.
- **`onChange` and `onView` must not send a move**, and `onChange` must not throw. They run in the middle of
  boardgame.io's own update, and a move sent from there is silently dropped.
- **Clients are also notified when nothing changed**, for example after a refused move, with a new but equal state.
  `openTable()` in [useMatch.ts](../front/src/match/useMatch.ts) reports each change once. Without that, a computer whose
  moves are all refused retries for ever.
- **Moves sent after the end of the game never reach `onRefused`.**
- **Create clients with `numPlayers` equal to the number of seats.**
- **Its undo and its events are switched off.** Ours go through `act`, `undo` and `redo`, the only ways to change a match.

### Saved games

- **A save holds the actions, not the resulting game.** Loading replays them, so a change of the rules, the cards or the
  random generator can make an old save unusable.
- **A save records the mode of its match.** One without a mode is a 1v1, from before there were modes.
- **Raise `SAVE_VERSION`** in [saves.ts](../front/src/match/saves.ts) for any such change after a release. It is still 1
  although one rule changed late, because nothing was released: a rare save from development may show "Can't be opened".
- **A save in the list can still fail to load.** The list does not replay it. The start screen then offers only "Delete".
- **The browser can refuse storage**, even to read `window.localStorage`. The game then runs from memory and says "This
  game is not being saved".

### Keyboard, clicks and screen

- **A held Enter key clicks a button again and again.** It used to play the hand, attack and end the turn in about 0.6 s,
  with no undo. [heldKeys.ts](../front/src/ui/heldKeys.ts) now allows one click per press, except for Undo and Redo.
- **The main button changes meaning after each click**, so the second click of a double click could attack.
  [useSendOnce.ts](../front/src/ui/useSendOnce.ts) drops it. Any new button whose action changes in place needs the same
  care. With several opponents, the second click on "Attack …" is let through on purpose: the first one only shows the
  amount.
- **Do not size anything with `vh`.** Use `--u` and `--vh` from [Screen.css](../front/src/ui/Screen.css).
- **`crypto.randomUUID` does not exist on plain http**, except on localhost. Opening the game from a phone on the home
  network is such a case, so match IDs come from `crypto.getRandomValues`.
- **`view` must stay the same object until the match changes.** The computer's timer depends on it.

### Installing packages

- **Check `front/package-lock.json` after every install.** npm on this computer is set to a private company registry. The
  lockfile must only contain `registry.npmjs.org` addresses. From the repository root, this must print nothing:

  ```bash
  grep '"resolved"' front/package-lock.json | grep -v registry.npmjs.org
  ```

- **This is why there is no automatic browser test.** Installing Playwright added private addresses and was undone. With
  the public registry, two tests would be worth adding first: a full game on the production build, and the crowded board at
  1280x720 and 850x390.

## 3. Rules that are easy to get wrong

You decided these:

- **Fleet HQ** gives +1 combat only for ships played after it is in play.
- **Stealth Needle** copies only a ship that is in play at that moment.
- **"Play all"** stops when cards are drawn, as in the official app.
- **Attacking:** you click the bases to destroy. In 1v1, the button then sends the rest to the player. With several
  opponents left, it asks for an amount first, so an attack can be split between them. It starts with all your combat,
  or with what knocks the player out if that is less.

These were settled during the work:

- **Blob World has 7 defense.** The `star-realms-core-game` project says 8, which is wrong.
- **An ability with nothing to act on is not used up.** It stays available for the turn and is offered once it can do
  something. It never triggers again by itself. Example: Patrol Mech's ally ability with an empty hand and discard pile.
- **An ability that would do nothing must never be in `legal`.** Otherwise the computer could repeat it for ever.
- **Stealth Needle cannot copy a Needle that has copied nothing.** The question would repeat for ever.
- **"Play all" offers Junkyard and similar bases before playing the ships**, while there are still cards in hand to scrap.
- **The screens and the computer must read `legal`**, not the state of each ability, which can be out of date during a
  forced discard.
- **A new kind of effect that asks the player something** must be added by hand to `DECISIONS` in
  [abilities.ts](../front/src/engine/abilities.ts). The compiler does not notice if it is missing.

## 4. The computer opponent

- In 1v1, it won 99 of 100 test games against random play. The design asks for 90%.
- In free-for-all, one computer against three random players must win 75 of 100.
- It takes about 5 actions a turn, 300 ms apart: usually 1.5 s, and about 5 s for the longest turn seen.
- It sees only its own view, never your hand or the order of the decks.
- If it fails or its action is refused, it ends its turn, or takes the first allowed action.

Known weaknesses, accepted for a simple opponent:

- It misses some wins that need a base-destroying or ally ability: 36 in 3,000 winnable 1v1 positions.
- It may scrap a Viper that it needed to win.
- With Junkyard and nothing else to scrap, it can scrap the card it has just bought.
- It never uses Recycling Station's discard option.
- It never uses an ally ability that was kept because it had nothing to act on.

## 5. Adding a mode

A mode is a `ModeRules` object. 1v1 and free-for-all each hold only their differences.

### Files to touch

1. **The rules:** a new file in [modes/](../front/src/engine/modes), built on
   [shared.ts](../front/src/engine/modes/shared.ts). Add its name to `GameMode` in
   [types.ts](../front/src/engine/types.ts) and to `MODES` in [index.ts](../front/src/engine/modes/index.ts).
2. **The saves:** the list of modes in the schema of [saves.ts](../front/src/match/saves.ts). The compiler tells you if
   you forget it.
3. **The start screen:** a form in [StartScreen.tsx](../front/src/ui/StartScreen.tsx), and the mode's name in the list
   of games. The compiler does not tell you about these.
4. **The tests:** `simulate()` and `newGame()` in the [test helpers](../front/test/engine/simulate.ts) take more than
   two players for a free-for-all.

The board needs nothing: it shows the list of opponents as soon as a match has more than two players, whatever the
mode.

### What Hunter would change

In Hunter you attack only the player on your left, but the bases of both neighbours. Setup, hand sizes and what happens
to a player who is out are those of free-for-all.

- **`attackTargets` answers for players and for bases at once.** Hunter needs two answers: `attackablePlayers()` and
  `targetableBases()` in [targets.ts](../front/src/engine/targets.ts) must stop sharing it.
- **The attack button asks for the amount** while several opponents are left, even if only one can be attacked. Decide
  whether one click is enough there.
- **The computer goes for the player with the most authority** (`byThreat()` in
  [chooseAction.ts](../front/src/ai/chooseAction.ts)). It only does what is legal, but the order makes no sense in
  Hunter.
- **Hunter First Blood** ends at the first defeat, and the player on the loser's right wins: only `winners` changes.

### Traps met with free-for-all

- **Only `whatToShow()` in [shown.ts](../front/src/match/shown.ts) decides whose hand is on screen.** A mode must not
  get round it. Ten mixes of people and computers are played against it, by
  [secrecy.test.tsx](../front/test/ui/secrecy.test.tsx) and
  [secrecy-people.test.tsx](../front/test/ui/secrecy-people.test.tsx).
- **The board is remounted when a hand appears or goes away** (its `key` in [App.tsx](../front/src/ui/App.tsx)).
  Without that, an enlarged card of the hand stayed in the page for a moment after the turn. So an open menu closes
  then, and what must survive, such as the opponent on display, is kept above the board.
- **Views arrive one seat after the other.** [useMatch.ts](../front/src/match/useMatch.ts) waits for all of them, or
  two positions would mix.
- **A `MutationObserver` misses a card that stays too long**, since nothing changes. The tests look at the page after
  each React commit instead (`onCommit` of `openApp()`).
- **Undo stops at a knock-out**, as at the end of a turn: the loser's hand and deck have just become public.
- **A player who is out stays in the match**, in `players` and in the list. Use `isOut()`, and do not count players to
  know who is left.
- **Count unfairness by seat, not only by place in turn order.** The old computer knocked the first seat out first in
  276 of 300 games, and turn order hid it.
- **The main button is not always the same element with several opponents.**
  [MainArea.tsx](../front/src/ui/MainArea.tsx) keeps the keyboard on it. "Pick a target" is `aria-disabled`, because a
  disabled button loses the focus.
- **Names can have 20 wide letters.** Look at `/demo.html?board=sixCrowded` after any change of the layout.

## 6. Before playing online

- **boardgame.io sends every client the starting state**, with the random seed, the hands and the order of the decks. It
  is reachable through `client.getInitialState()` and `reset()`. This is harmless on one shared screen, but online it
  would let anyone cheat. Filter it first, and call neither function until then.
- **A malformed action throws an error** instead of being refused. A server must check what it receives.

## 7. Known limits

- The same game open in two tabs: the last tab to act overwrites the other's turns.
- Player names are not remembered between games.
- The opponent you keep on display is forgotten when the page is reloaded.
- The list of opponents cuts long names. The whole name is at the top of the board, and on the attack button.
- Zooming on a card has no keyboard equivalent.
- A clickable base's defense is missing from the name that screen readers announce.
- The page icon is still the Vite logo.
- Opened games stay in memory until the page is reloaded. They are small.

## 8. How it was tested

- **1153 automatic tests** take about 90 seconds. They include whole random games, the computer playing itself, and ten
  free-for-alls played on screen to check that nobody sees another hand. Those ten are the slowest, so they are in two
  files, which run side by side.
- **Full games in Chrome**, on the development server and on the production build. For free-for-all, a script played one
  person against five computers, and two people with a computer.
- **The final review of 1v1** compared all 49 card definitions with the design. It also played 60 two-player games and
  compared every undo and redo it made, without a difference.
- **`/demo.html`**, on the development server only, shows prepared boards without playing up to them. The names are in
  [demoBoards.ts](../front/src/ui/demoBoards.ts), for example `?board=crowded`, `?board=forcedDiscard` or `?board=six`.

## Housekeeping

- `docs/screenshots/` holds the publisher's art, and `1000058778.jpg` shows a private notification. Do not publish it.
- `star-realms-core-game` has no licence: take ideas from it, never code or images.
- Nothing uses `front/jsonata.txt`. It was kept in case it is your notes.
