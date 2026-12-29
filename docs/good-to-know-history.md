# History panel: good to know

What we learned while building the history panel (branch `history-panel`, 2026-12-29 and 30), and that is not obvious from
reading the code. The intended behaviour is in the [design](superpowers/specs/2026-12-29-history-panel-design.md), the
manual checks are in the [README](../front/README.md). See also [1v1: good to know](1v1-good-to-know.md) and
[Free-for-all: good to know](good-to-know-ffa.md).

Contents:

1. [Still to check or decide](#1-still-to-check-or-decide)
2. [How it fits together](#2-how-it-fits-together)
3. [What must stay secret](#3-what-must-stay-secret)
4. [Opening, closing and scrolling](#4-opening-closing-and-scrolling)
5. [Lines and totals](#5-lines-and-totals)
6. [Testing](#6-testing)
7. [Decisions taken while building](#7-decisions-taken-while-building)
8. [Small things left as they are](#8-small-things-left-as-they-are)

## 1. Still to check or decide

- **The owner has not used it in a real game yet.** Open it, and see if it has what you were looking for. This is the last
  "done when" item of the design.
- **To decide: the history cannot be opened once the game is over.** [EndScreen.tsx](../front/src/ui/EndScreen.tsx) covers
  the board and only offers "New game", so the last turn cannot be read. The old log had the same limit, and the design
  does not mention it. A button on the end screen would solve it.
- **It has not been tried on a real phone**, nor with a real screen reader. A double tap in Safari on an iPhone is worth a
  try: we don't know whether it is reported as a double click, which section 4 relies on.

## 2. How it fits together

- **The rules record the cause of each event**, in `GameEvent` of [types.ts](../front/src/engine/types.ts): the price, the
  card responsible, where a scrapped card was, the authority before and after. The screen never guesses. An early mockup
  did, by comparing positions, and blamed the wrong card for a discard.
- **[historyOf.ts](../front/src/ui/historyOf.ts) turns the log into turns, lines and words**, without React.
  [History.tsx](../front/src/ui/History.tsx) only displays them.
- **To add a kind of event**, add it to `GameEvent`. The type check then fails in `sentenceOf()` until it has a sentence.
- **Old saves get the details too**, because a save holds actions and loading replays them. So `SAVE_VERSION` did not
  change.
- **The labels that float over the cards read the same log.** Check them after any change of the events.

## 3. What must stay secret

- **All players read the same history.** On a shared screen the next player sees it too, so drawn cards are counted, never
  named, even your own.
- **Three things are never named**: drawn cards, cards left in hand at the end of a turn, and the cards of a player who is
  knocked out.
- **Card names carry copy number 0**, as in `scout#0`. Real copies count from 1. With the real number, someone could follow
  one copy into a hand, and a floating label could take the name for a card on the table. Enlarging a card still works.
- **A card can be public, then hidden again, within one action**: discarded, then reshuffled into the deck. Naming it is
  correct, so the secrecy test has an exception for it.

## 4. Opening, closing and scrolling

- **There is no backdrop**, so that the cards beside the panel can still be enlarged. `onClickCapture` in
  [Board.tsx](../front/src/ui/Board.tsx) catches a click outside: it closes the panel and does nothing else.
- **The click that closes it is guarded for 500 ms, not 300.** The first version used 300 ms, like a card that is played,
  and the final review found this:
  1. The player double-clicks "End turn" to close the panel. `onClickCapture()` in `Board.tsx` stops the first click.
  2. After 300 ms, `guardSecondClick()` in [useSendOnce.ts](../front/src/ui/useSendOnce.ts) stops protecting.
  3. The second click comes at 400 ms, which many systems still count as a double click. The turn ends, and undo cannot
     take that back.

  Use `SLOW_DOUBLE_CLICK` whenever a click uncovers something else.
- **The second click of a double click on "History" lands outside the panel.** It must not close it, hence the check of
  `event.detail`.
- **Opening it folds an attack amount** ("Send 2 to Bob" goes back to "Attack Bob"), like any click elsewhere.
- **It follows new events only for a reader who is at the end**, with 4 px of tolerance: with a scaled display, the
  position at the end is not a whole number.

## 5. Lines and totals

- **What a card gives goes on its line, even later in the turn.** An ally ability that triggers after other plays is added
  to the earlier line, so lines are not strictly in order of time. The design chose this.
- **Authority gains are joined only when they follow each other.** If another card gave some in between, one total would
  claim "40 → 51" for a gain of 7. For the same reason, plays that give authority are never merged into "×3".
- **The first turn has no "turn started" event.** `historyOf()` takes its player from the first event, or from the active
  player when the log is empty.
- **Size is not a concern on a computer.** Grouping 1,912 events took about 1 ms. Displaying 1,004 lines took about 120 ms
  in the test environment. The panel draws every line, and this was not timed on a phone.

## 6. Testing

- **Two tests guard the secrets.** [events.test.ts](../front/test/engine/events.test.ts) checks every action of whole
  simulated games. The games played on screen (`secrecyHelpers.tsx`) also open the panel now and then. We put the real
  copy numbers in on purpose, and the game we tried failed as it should.
- **`save-before-history.json` was made before the events changed.** Do not generate it again: it proves that an older save
  opens with the details.
- **`/demo.html?board=history` and `?board=sixHistory`** have a long history. The computer plays every seat, from a fixed
  seed. A change of the rules or of the computer can move the position, or end the game too early: then choose another
  seed in [demoBoards.ts](../front/src/ui/demoBoards.ts).
- **"Nothing to press" in `app.test.tsx` can just mean a busy computer.** That test waits at most 1 s of real time for each
  step. It failed three times when 12 test processes ran at once, and passed alone and in a plain `npx vitest run`. Its
  longest wait was the same as on `main`, 0.2 to 0.3 s.
- **To split the suite into parallel parts**, run `test/ui` and `test/match` first, without the secrecy games, then the
  computations. Check that the totals add up: a wrong `-t` filter skips tests silently.
- **Test double clicks with a delay.** The first tests fired both clicks at once, so they missed the bug of section 4.

## 7. Decisions taken while building

Those the plan did not foresee, and what it costs if they were wrong.

| Decision | Why | Cost if wrong |
|---|---|---|
| Work in the main folder on `history-panel`, without a separate worktree | The plan named that branch | None |
| Accept that the new secrecy test failed before the change, where the plan expected a pass | It reads the new facts of the events | None |
| `historyOf.ts`, not `history.ts` as in the plan | It clashes with `History.tsx` where file names ignore case, as on macOS | A rename |
| The test "closes when the board gives way to a hand" is in `sharing.test.tsx` | What it needs to find such a match is there | None |
| The games on screen open the history every 20 actions, not 5 | At 5, the slowest tests took far too long | A leak on screen that lasts less could be missed. The test of the events still checks every action |
| A commit of its own for the documents | They needed the final number of tests | None |
| Leave the end screen as it is | The design is silent, and the old log had the same limit | The last turn cannot be read, see section 1 |

## 8. Small things left as they are

Found by the final review, and left for later.

- **Escape stops working once the keyboard has left the panel.** Right-click the board, then press Escape: the panel stays
  open, because [useDialog.ts](../front/src/ui/useDialog.ts) only hears keys pressed inside it. A 10 ms double click on
  "History" does the same. "Close" and a click on the board still work. Possible fix: listen on `document` while it is open.
- **A click on a disabled button does not close it**, as browsers send no click: a knocked-out opponent in the list, or
  "Select a card" in a choice. Possible fix: `aria-disabled`, as in `AttackButton.tsx`.
- **On very small windows, "History" covers the name on the Explorer pile**: seen at 667x375 and 640x360, not at 850x390.
  Both buttons have a minimum height of 34 px, while the row above the cards shrinks. Possible fix: put them side by side.
- **While a computer plays, the list is grouped again on every redraw of the board**, even on a hover, because `Board`
  then makes a new `view` each time. This has no visible effect. Possible fix: make `useMemo` in `History.tsx` depend on the log.
