# Star Realms

A deck-building game in the browser, on one shared screen. In 1v1, two people
play, or one person against a simple computer opponent. A free-for-all takes 3
to 6 players, each a person or the computer, with at least one person. Games
are saved in the browser after each action, and can be continued from the start
screen.

The rules and the design are in the design documents of
[1v1](../docs/superpowers/specs/2026-12-28-1v1-game-design.md) and of
[free-for-all](../docs/superpowers/specs/2026-12-29-free-for-all-design.md).

## Commands

Run them from this folder, after `npm install`.

| Command             | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Starts the game for development                 |
| `npx vitest run`    | Runs all tests once (`npm test` keeps watching) |
| `npm run typecheck` | Checks the types                                |
| `npm run lint`      | Checks the code style                           |
| `npm run build`     | Checks the types, then builds into `dist/`      |
| `npm run preview`   | Serves the build                                |

## Folders

```
src/
  engine/    the rules: TypeScript, no React and no boardgame.io
    cards       definitions of all cards, effects written as data
    effects     one handler per kind of effect
    modes/      standard (1v1), freeForAll, and what the two share
  match/     undo, redo, log and saved games, the boardgame.io connection, and
             whose hand may be seen (shown.ts)
  ai/        computer opponent
  ui/        React
data/        the card list that the tests compare the definitions with
test/        one folder per folder of src/
```

`src/ai` and `src/ui` only ever read a player's view of the game, never its
whole state; only `src/ui/demoBoards.ts`, which never ships, does. Raise
`SAVE_VERSION` in `src/match/saves.ts` whenever a change of the rules, the cards
or the random generator could alter a saved game.

## Checks in a real browser

The unit tests run without a layout, and all but `production.test.ts` load the
development build of boardgame.io, so check these by hand after a change of the
screens or of the match layer.

**Layout.** With `npm run dev`, open `/demo.html?board=crowded` at 1280x720 and
at 850x390. The page does not scroll; every card, pool, pile and button is
fully inside the window; each hand card can be clicked on its visible part.
Do the same with several opponents, on `?board=three`, `?board=six` and
`?board=sixCrowded`, which has the longest names; on the last two, also after a
click on "Attack …", which shows `−` and `+`.

Then click "History" on `?board=history` and `?board=sixHistory`, at both sizes:

- "Menu" and "History" cover neither each other nor a card or a name;
- everyone's authority, the trade and combat, and the main button stay visible
  beside the panel;
- the heading of a turn stays in view while its lines scroll;
- a card enlarged from its name is whole, and does not cover that name.

An unknown name, as in `/demo.html?board=list`, lists all the boards. This page
is not part of the build.

Check it on a real phone too, held sideways, with the address bar visible, in a
1v1 and in a free-for-all of six: no card of the hand covers a played card, and
every button can be hit with a finger.

**Game.** With `npm run build`, then `npm run preview`, and the browser console
open, which must stay free of errors:

1. Play a game against the computer to the end: "… wins" appears.
2. Start a game for two: the "Pass to …" screen shows no card.
3. Play a card, reload the page: "Continue" is offered, and after it Undo still
   takes the card back.
4. Play a free-for-all against computers only, as the form opens, to the end. A
   player who is knocked out is marked "Out" in the list. If that is you first,
   "You are out" appears, and after "Watch" the game goes on to "… wins".
5. Play a free-for-all with at least two people: a hand is shown only once its
   owner has pressed "Show my hand", and none while a computer plays.
