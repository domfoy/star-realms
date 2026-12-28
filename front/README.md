# Star Realms 1v1

A two-player deck-building game in the browser: two people on one screen, or
one person against a simple computer opponent. Games are saved in the browser
after each action, and can be continued from the start screen.

The rules and the design are in
[the design document](../docs/superpowers/specs/2026-12-28-1v1-game-design.md).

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
    modes/      standard (1v1)
  match/     undo, redo, log and saved games, and the boardgame.io connection
  ai/        computer opponent
  ui/        React
data/        the card list that the tests compare the definitions with
test/        one folder per folder of src/
```

`src/ai` and `src/ui` only ever see a player's view of the game, never its
whole state. Raise `SAVE_VERSION` in `src/match/saves.ts` whenever a change of
the rules, the cards or the random generator could alter a saved game.

## Checks in a real browser

The unit tests run without a layout, and all but `production.test.ts` load the
development build of boardgame.io, so check these by hand after a change of the
screens or of the match layer.

**Layout.** With `npm run dev`, open `/demo.html?board=crowded` at 1280x720 and
at 850x390. The page does not scroll; every card, pool, pile and button is
fully inside the window; each hand card can be clicked on its visible part.
An unknown name, as in `/demo.html?board=list`, lists the other boards. This
page is not part of the build.

Check it on a real phone too, held sideways, with the address bar visible: no
card of the hand covers a played card.

**Game.** With `npm run build`, then `npm run preview`, and the browser console
open, which must stay free of errors:

1. Play a game against the computer to the end: "… wins" appears.
2. Start a game for two: the "Pass to …" screen shows no card.
3. Play a card, reload the page: "Continue" is offered, and after it Undo still
   takes the card back.
