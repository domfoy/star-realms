# History Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A side panel, opened by a "History" button on the board, that tells turn by turn what happened, how much, and because of which card.

**Architecture:** The rules engine records the cause and the amounts in each event. A pure function groups the log into turns and lines, another turns a line into words. A React panel shows them over the left of the board and replaces the log of the Menu window.

**Tech Stack:** TypeScript 5, React 18, Vite 5, Vitest 1.6, zod 4. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-29-history-panel-design.md`. Read it with this plan; section numbers below refer to it. Known traps: `docs/1v1-good-to-know.md` and `docs/good-to-know-ffa.md`.

## Global Constraints

- Paths are relative to `front/`, except those starting with `docs/`. Run all commands from `front/`.
- No `as`, `as const`, non-null `!`, `any` or `<T>x`, tests included.
- `src/engine/` imports nothing from React, `src/match/`, `src/ai/` or `src/ui/`. `src/ui/` reads the game only through views, except `demoBoards.ts`.
- A match stays plain JSON. `SAVE_VERSION` stays 1.
- The history never names a drawn card, a card left in hand at the end of a turn, or the cards of a player who is knocked out.
- Panel: `max(calc(34 * var(--u)), 300px)` wide. Text: `max(calc(1.25 * var(--u)), 13px)`. No `vh`: use `--u` and `--vh`.
- Any `transition`, `animation` or `@keyframes` goes inside `@media (prefers-reduced-motion: no-preference) {`, written exactly so, and lasts at most 150 ms. `controls.test.tsx` checks both.
- Existing tests keep their assertions, except where a task names them.
- A test below that is only a title and expected values: write the body, in the style of the tests around it. Tests share no mutable state.
- Work on the branch `history-panel`. Stage files by explicit path, never `git add -A`: `docs/screenshots/1000058778.jpg` must never be committed. Do not push.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- "Full check" means the command below, which runs its three parts side by side (about 70 s). `build` includes the type check. It must end with `exit 0`.

```bash
npx vitest run & a=$!; npm run lint & b=$!; npm run build & c=$!; s=0; for p in $a $b $c; do wait $p || s=1; done; echo "exit $s"
```

## Review Focus

1. **A double click on the board, or on "Close", while the panel is open.** The first click closes it; the second must not play or buy the card underneath. Test in Task 3.
2. **A double click on "History".** The panel stays open: the second click must not count as a click on the board. Test in Task 3.
3. **A card that gave something, then left the table, while the panel names it.** The floating label appears over the pools, as before, not over the name in the panel. Test in Task 3.
4. **Two authority gains of one card with another card's gain between them.** They are shown apart, so that no line claims "40 → 51" for a gain of 7. Test in Task 2.
5. **An attack for more than what is left** (older saves contain some). The history shows "→ 0", never a negative number. Test in Task 1.

## Files

| File | Responsibility |
|---|---|
| `src/engine/types.ts` | The events, with their causes |
| `src/engine/zones.ts`, `actions.ts`, `choices.ts`, `effects.ts`, `modes/freeForAll.ts` | Record the causes |
| `src/ui/history.ts` (new) | The log as turns and lines, and a line as words; pure |
| `src/ui/History.tsx`, `History.css` (new) | The panel |
| `src/ui/Board.tsx`, `Board.css` | The button, opening and closing |
| `src/ui/useSendOnce.ts` | Also guards the click that closes the panel |
| `src/ui/Menu.tsx`, `Menu.css`, `describe.ts` | Lose the log |
| `src/ui/GameLog.tsx`, `GameLog.css` | Deleted |
| `src/ui/demoBoards.ts` | Two boards with a long history |

---

### Task 1: Events that carry their cause

**Files:**
- Modify: `src/engine/types.ts`, `src/engine/zones.ts`, `src/engine/actions.ts`, `src/engine/choices.ts`, `src/engine/effects.ts`, `src/engine/modes/freeForAll.ts`
- Create: `test/engine/events.test.ts`, `test/match/save-before-history.json`
- Test: also `test/match/saves.test.ts`; expected events in `turn`, `combat`, `special-cards`, `free-for-all` and `choices` tests of `test/engine/`, and the event literals of `test/ui/controls.test.tsx`

**Interfaces:**
- Produces, in `types.ts`. All fields are required:

```ts
export type ScrapOrigin = "hand" | "discard" | "tradeRow" | "inPlay";

export type GameEvent =
  | { type: "turnStarted"; player: PlayerId }          // now apart from "shuffled"
  | { type: "shuffled"; player: PlayerId }
  | { type: "drew"; player: PlayerId; count: number }  // never says which cards
  | { type: "played" | "discarded"; player: PlayerId; card: CardId }
  | { type: "acquired"; player: PlayerId; card: CardId; terms: { paid: number } | { freeWith: CardId } }
  | { type: "scrapped"; player: PlayerId; card: CardId; from: ScrapOrigin; source: CardId | null } // null: by its own ability
  | { type: "baseDestroyed"; player: PlayerId; card: CardId; by: PlayerId; using: { combat: number } | { card: CardId } } // player: the owner
  | { type: "gained"; player: PlayerId; source: CardId; resource: "trade" | "combat"; amount: number }
  | { type: "gained"; player: PlayerId; source: CardId; resource: "authority"; amount: number; before: number; after: number }
  | { type: "movedToDeck"; player: PlayerId; card: CardId }
  | { type: "copied"; player: PlayerId; card: CardId; copyOf: string }
  | { type: "attacked"; player: PlayerId; target: PlayerId; amount: number; before: number; after: number } // authority; after is never below 0
  | { type: "mustDiscard"; player: PlayerId; by: PlayerId; source: CardId }
  | { type: "eliminated"; player: PlayerId }
  | { type: "won"; players: PlayerId[] };
```

- [ ] **Step 1: Keep a save made before the change.** This must run before any other step. Create `fixture.ts` in `front/`, run `npx vite-node fixture.ts`, then delete it. It prints nothing, and `test/match/save-before-history.json` is about 9 KB.

```ts
import { writeFileSync } from "node:fs";
import { createSaveStore } from "./src/match/saves";
import { MemoryStorage, randomMatch } from "./test/match/helpers";

const storage = new MemoryStorage();
const match = randomMatch(1, "old").at(120);
if (!match) throw new Error("Too short");
createSaveStore(storage, () => new Date("2026-12-29T12:00:00Z")).save(match);
const key = storage.key(0);
if (key === null) throw new Error("Not saved");
writeFileSync(
  "test/match/save-before-history.json",
  JSON.stringify({ key, text: storage.getItem(key) }) + "\n",
);
```

- [ ] **Step 2: Write the failing tests** in `events.test.ts`. Each checks one event with `toContainEqual`, on states built with `game()` or `freeForAll()`:

| Title | Situation | Expected |
|---|---|---|
| a purchase says its price | buy Ram | `terms: { paid: 3 }` |
| a free ship says which card gave it | the ally ability of Blob Carrier, taking Ram | `terms: { freeWith: "blobCarrier#1" }` |
| a scrap from hand / from the discard pile | Trade Bot, picking a Scout from each | `from: "hand"` / `"discard"`, `source: "tradeBot#1"` |
| a scrap from the trade row | Battle Pod, picking Cutter | `from: "tradeRow"`, `source: "battlePod#1"` |
| a card that scraps itself | scrap ability of Explorer | `from: "inPlay"`, `source: null` |
| a base destroyed by combat | attack The Hive with 5 combat | `player: "1"`, `by: "0"`, `using: { combat: 5 }` |
| a base destroyed by a card | Missile Mech | `by: "0"`, `using: { card: "missileMech#1" }` |
| a forced discard, one opponent | Imperial Fighter | `player: "1"`, `by: "0"`, `source: "imperialFighter#1"` |
| a forced discard, on a chosen opponent | the same with 3 players, picking "2" | `player: "2"`, `by: "0"`, same source |
| an authority gain | Cutter at 50 | `amount: 4, before: 50, after: 54` |
| an attack | 5 on an opponent at 50 | `before: 50, after: 45` |
| an attack for more than is left | 60 on an opponent at 50 | `amount: 60, before: 50, after: 0` |

- [ ] **Step 3: Write the secrecy test**, also in `events.test.ts`:

```ts
test.each([2, 3, 4, 5, 6])("%i players: no event names a hidden card", (count) => {
  for (const seed of [1, 2, 3])
    for (const { before, after, events } of steps(seed, count)) {
      const shuffled = events.some((event) => event.type === "shuffled");
      const hiddenAfter = hiddenCards(after);
      const hidden = new Set(
        [...hiddenCards(before)].filter((card) => hiddenAfter.has(card)),
      );
      for (const event of events) {
        if (event.type === "movedToDeck") continue; // openly put there
        if (event.type === "discarded" && shuffled) continue; // seen on the way
        expect(cardsNamed(event).filter((card) => hidden.has(card))).toEqual([]);
      }
    }
});
```

  Helpers in the same file: `steps(seed, count): Step[]` is `simulate()` with `randomLegal` for each seat, then `replay()`. `hiddenCards(state): Set<CardId>` holds every hand, every deck and the trade deck. `cardsNamed(event): CardId[]` holds `card`, `source`, `terms.freeWith` and `using.card`, whichever exist. The `acquired` event of a ship that then goes on the deck names a card of the trade row, so it needs no exception.

- [ ] **Step 4: Write the save test** in `saves.test.ts`: "a save made before the history opens with its details". Read the fixture with `readFileSync` and a zod schema `{ key: string, text: string }`, put it in a `MemoryStorage`, and load `"old"`. The log has 26 `acquired` events, all with `terms`, and 13 `attacked` events, all with `before` and `after`.

- [ ] **Step 5: Run them.** `npx vitest run test/engine/events.test.ts test/match/saves.test.ts`. Expected: FAIL, the new fields are missing. The secrecy test passes already.

- [ ] **Step 6: Implement.** Change the types, then follow the compiler (`npm run typecheck`). New signatures:

```ts
// zones.ts
type Acquired = Extract<GameEvent, { type: "acquired" }>;
type BaseDestroyed = Extract<GameEvent, { type: "baseDestroyed" }>;
export function acquireCard(state: GameState, playerId: PlayerId, card: CardId, to: "deck" | "discard", terms: Acquired["terms"], events: GameEvent[]): void;
export function destroyBase(state: GameState, card: CardId, cause: Pick<BaseDestroyed, "by" | "using">, events: GameEvent[]): void;
export function scrapCard(state: GameState, playerId: PlayerId, card: CardId, cause: { from: ScrapOrigin; source: CardId | null }, events: GameEvent[]): void;
/** Moves a card the caller has taken out of its place, without an event. */
export function putInScrapHeap(state: GameState, card: CardId): void;
// effects.ts
export function mustDiscard(state: GameState, target: PlayerId, cause: { by: PlayerId; source: CardId }, events: GameEvent[]): void;
```

  - `scrapCard` is `putInScrapHeap` plus the event. `defeated()` in `freeForAll.ts` calls `putInScrapHeap`, in place of the event list it throws away.
  - In `choices.ts`, the cause is the effect returned by `takeAsked()`: its `player` and `source`. `scrapPicked` knows the origin from which pile gave the card.
  - Authority events are pushed where the authority changes, from the values just before and after.

- [ ] **Step 7: Update the expected events** of the existing tests listed under Files: only add the new fields.

- [ ] **Step 8: Full check**, then commit: `feat: say in each event what caused it`.

---

### Task 2: The log as turns and sentences

**Files:**
- Create: `src/ui/history.ts`, `test/ui/history.test.ts`

**Interfaces:**
- Consumes: `GameEvent` of Task 1, `MatchView` and `LogEntry` of `src/match/match.ts`, `cardCount` of `describe.ts`.
- Produces:

```ts
export interface Gain {
  resource: "trade" | "combat" | "authority";
  amount: number;
  authority: { before: number; after: number } | null; // only for authority
}
export type LineEvent =
  | Exclude<GameEvent, { type: "gained" | "turnStarted" }>
  | { type: "gave"; player: PlayerId; card: CardId }; // a card with no other line this turn
export interface HistoryLine { event: LineEvent; times: number; gains: Gain[] }
export interface HistoryTurn {
  turn: number;
  player: PlayerId;
  isNews: boolean; // "Since your last turn" goes above it; true for one turn at most
  lines: HistoryLine[];
}
export function historyOf(view: MatchView): HistoryTurn[];

/** Words, a card by def id, or a change of authority. */
export type Part = string | { card: string } | { before: number; after: number };
/** `player` is the one whose turn it is: they are not named. */
export function sentenceOf(line: HistoryLine, player: PlayerId, names: Record<PlayerId, string>): Part[];
```

**Rules of `historyOf`**, beyond spec section 4:
- Turns follow `LogEntry.turn`. The player is the one of `turnStarted`; for turn 1, the one of the first event, or `view.game.active` when the log is empty.
- `isNews` is the turn after the last finished turn of `view.game.you`, as `startOfNews()` in `GameLog.tsx` finds it today.
- A gain goes to the last line of the turn whose event has `card === source` and is `played`, `copied`, `scrapped` or `gave`. Without one, a `gave` line is added.
- One gain per resource and line. Exception: an authority gain is added to the previous one only if it starts where that one ended; otherwise it stays apart.
- Then, `played` lines in a row merge when they have the same def id and the same gains, none of them authority. `times` counts them, and the amounts are summed.

- [ ] **Step 1: Write the failing tests of `historyOf`**, from real matches (`play`, `matchOf`) where possible, otherwise from a log written by hand:
  - "an empty log has the heading of the first turn": one turn, `turn: 1`, `player` the active one, `lines: []`.
  - "each turn has its player, and the last finished one marks the news": the match of `threeTurns()` in `controls.test.tsx`, moved to `test/ui/helpers.tsx` and exported. Players `["0", "1", "0"]`, `isNews` `[false, true, false]`.
  - "no news before your first turn has ended".
  - "a card's line has what it gave": Cutter gives `[{ authority 4, 50 → 54 }, { trade 2 }]`, in the order of the events.
  - "a late ally ability adds to the line of its card": Ram, Scout, then Blob Fighter. The first line, Ram, has one combat gain of 7: its 5, and 2 from its ally ability.
  - "a base played on an earlier turn gets a line of its own": `gave`, once, at the start of the turn.
  - "a card that scraps itself gives on the line of the scrap": Explorer, `scrapped` with 2 combat, while its `played` line keeps 2 trade.
  - "the same plays in a row merge": three Scouts give one line, `times: 3`, trade 3. Scout, Viper, Scout give three lines.
  - "plays that change authority do not merge": two Cutters give two lines.
  - "authority gained around another card's gain stays apart" (Review Focus 4): log by hand, card A 40 → 43, card B 43 → 47, card A 47 → 51. Line A has two authority gains, `40 → 43` and `47 → 51`.
  - "an undo takes its lines back": `historyOf` before an action equals `historyOf` after that action and its undo.

- [ ] **Step 2: Write the failing test of `sentenceOf`**, a `test.each` with Ann ("0") playing, Bob ("1"), Cy ("2"). Read the parts as text, a card as its name and a change as `42 → 31`:

| Event | Text |
|---|---|
| played Cutter, `times` 1 / Scout, `times` 3 | `Played Cutter` / `Played Scout ×3` |
| gave, by Blob Wheel | `Blob Wheel` |
| drew 1 / 5 | `Drew a card` / `Drew 5 cards` |
| shuffled | `Shuffled the discard pile into a new deck` |
| acquired Ram, paid 3 / free with Blob Carrier | `Bought Ram for 3 trade` / `Took Ram for free, with Blob Carrier` |
| scrapped Viper with Trade Bot, from hand / discard | `Scrapped Viper from hand, with Trade Bot` / `Scrapped Viper from the discard pile, with Trade Bot` |
| scrapped Ram from the trade row, with Battle Pod | `Scrapped Ram from the trade row, with Battle Pod` |
| scrapped Explorer from play, no source | `Scrapped Explorer from play` |
| discarded Scout | `Discarded Scout` |
| Bob's The Hive destroyed, 5 combat / Missile Mech | `Destroyed Bob's The Hive with 5 combat` / `Destroyed Bob's The Hive, with Missile Mech` |
| movedToDeck Ram | `Put Ram on top of the deck` |
| Stealth Needle copied Ram | `Stealth Needle copied Ram` |
| attacked Bob, 11, 42 → 31 | `Attacked Bob for 11 42 → 31` |
| Bob must discard, by Ann, Battlecruiser | `Bob must discard a card, because of Battlecruiser` |
| Bob eliminated | `Bob is out` |
| won by Ann / by Ann and Cy | `Ann won the game` / `Ann and Cy won the game` |

  One more case: when the player of an event is not the one whose turn it is, a verb line starts with their name: `Bob drew a card`.

- [ ] **Step 3: Run them.** `npx vitest run test/ui/history.test.ts`. Expected: FAIL, no such module.
- [ ] **Step 4: Implement `history.ts`.** End the `switch` on the event type so that a new type is a compile error, as in `describeEvent()`.
- [ ] **Step 5: Run them again.** Expected: PASS. Then the full check, and commit: `feat: group the log by turn and card`.

---

### Task 3: The panel

**Files:**
- Create: `src/ui/History.tsx`, `src/ui/History.css`, `test/ui/history-panel.test.tsx`
- Modify: `src/ui/Board.tsx`, `src/ui/Board.css`, `src/ui/Menu.tsx`, `src/ui/Menu.css`, `src/ui/describe.ts`, `src/ui/useSendOnce.ts`
- Delete: `src/ui/GameLog.tsx`, `src/ui/GameLog.css`, and `describeEvent()` in `describe.ts`
- Test: `test/ui/helpers.tsx`, `controls`, `app`, `computer-refused` tests of `test/ui/`

**Interfaces:**
- Consumes: `historyOf`, `sentenceOf`, `Part` of Task 2.
- Produces: `export function History(props: { view: MatchView; onClose(): void })`. The root is a dialog named "History", class `history`; the list inside has `role="log"` and the label "History"; the button on the board is named "History", class `board__history`.
- `useSendOnce` also returns `guardSecondClick(): void`, which makes `dropSecondClick` ignore the second click of a double click, as after `send`.

**Decisions:**
- **No backdrop.** A layer over the board would stop cards from being enlarged while reading. Instead, `onClickCapture` of `Board` handles any click outside `.history` while the panel is open, in this order:
  1. a click that ends a long press: stopped, as today;
  2. panel open and click outside it: stopped; if `event.detail <= 1`, the panel also closes;
  3. otherwise `dropSecondClick`, as today.
- Every way of closing goes through one function in `Board`, which calls `setOpen(null)` and `guardSecondClick()`.
- `open` in `Board` gains the value `"history"`. `windowOpen` then already switches the undo keys off.
- **Card names** carry `` data-card={`${defId}#0`} ``, so that the zoom of the board works on them. Copies are numbered from 1: number 0 is no real card, so neither `Labels` nor the secrecy tests can take a name for a card on the table. Say so in a comment.
- **Scrolling:** on opening, the "Since your last turn" heading goes to the top, or the list to its end without one. A ref remembers, at each scroll and after opening, whether the list is within 4 px of its end; when the log changes, a layout effect goes to the end only if it was.
- **Look**, as in the approved mockup: `.superpowers/brainstorm/2817670-1798582276/content/history-forms-v4.html`, if it is still there. Panel at `inset: 0 auto 0 0`, `z-index: 20`, sliding in within 150 ms. Turn headings are `h3`, `position: sticky`, name on the left and "Turn 13" on the right. The mark is an `h3` in `#ffe45c`. `attacked`, `baseDestroyed` and `eliminated` lines are `#ff9c92`; `drew` and `shuffled` lines are `#b9c3da`. Gains use `<Amount>`, whose label says for example "4 authority". A change of authority has the label "from 42 to 31 authority".
- **Button:** right under "Menu", `calc(0.5 * var(--u))` below it, same width, `z-index: 11`. "Menu" is `max(3.6u, 34px)` high.
- **Menu:** the scrap heap takes the whole width.

- [ ] **Step 1: Write the failing tests** in `history-panel.test.tsx`:
  - "the History button opens the panel, on what is new": `threeTurns()`. The headings are `Ann Turn 1`, `Since your last turn`, `Bob Turn 2`, `Ann Turn 3`, in that order.
  - "a line says what a card gave": the line of Cutter contains the images "4 authority", "2 trade" and "from 50 to 54 authority".
  - "Close and Escape close it, and give the keyboard back": after each, no dialog, and "History" has the focus.
  - "a click on the board only closes it": with a Scout in hand, click it. The panel is gone and `act` was not called. A later click plays it.
  - "a double click on the board, or on Close, plays nothing" (Review Focus 1): `fireEvent.click` with `detail: 1`, then `detail: 2` on a hand card. `act` was not called.
  - "a double click on History leaves it open" (Review Focus 2): `detail: 1` on the button, then `detail: 2` on the button again.
  - "the panel keeps the keyboard inside": as the same test of the menu.
  - "the undo keys do nothing while it is open": Ctrl+Z, `undo` not called.
  - "it opens during a choice, and the choice is still there after".
  - "hovering a card name for 300 ms enlarges the card".
  - "a label over a card that has left goes to the pools" (Review Focus 3): panel open, an update where Explorer scraps itself for 2 combat. No `[data-card]` inside `.history` ends with anything but `#0`, and the label "+2 Combat" is placed from `.pools`; stub `getBoundingClientRect` of `.pools` to tell.
  - "new events are followed only from the end": `vi.spyOn(Element.prototype, "scrollHeight", "get")` and the same for `clientHeight`, restored after the test. At the end, an update sets `scrollTop` to the new height. After a `fireEvent.scroll` higher up, an update leaves it alone.
  - "it closes when the board gives way to a hand": in the app, with two people and a computer (`hhc`), open it while the computer plays. No dialog is left on the "Pass to…" screen, nor on the board after it.

- [ ] **Step 2: Run them.** `npx vitest run test/ui/history-panel.test.tsx`. Expected: FAIL, no "History" button.
- [ ] **Step 3: Implement** the panel, the button and the closing, as decided above.
- [ ] **Step 4: Remove the old log**, and move its tests:
  - `controls.test.tsx`: delete the `describeEvent` table (Task 2 covers it) and "the log marks where your last turn ended" (Step 1 covers it). "the log says who is out" and "no mark before your first turn has ended" click "History" in place of "Menu". Add to "the menu shows the scrap heap…": no `role="log"` in the menu.
  - `app.test.tsx` and `computer-refused.test.tsx`: where a test reads the log, it clicks "History", and expects the new sentences.
  - `ALWAYS_THERE` in `helpers.tsx` gains `History`.
- [ ] **Step 5: Full check**, then commit: `feat: show the history in a side panel`.

---

### Task 4: Proof on whole games, demo boards and documents

**Files:**
- Modify: `src/ui/demoBoards.ts`, `test/ui/demoBoards.test.tsx`, `test/ui/secrecyHelpers.tsx`, `README.md`, `docs/1v1-good-to-know.md`, `docs/good-to-know-ffa.md`

**Interfaces:**
- Consumes: the "History" button, `.history` and its "Close" button from Task 3.
- Produces: demo boards `history` (1v1) and `sixHistory`.

- [ ] **Step 1: Write the failing tests.**
  - `demoBoards.test.tsx`: the two names at the end of the list, and "the history boards have a long log and a hand of their own": at least 13 turns for `history`, at least 31 for `sixHistory`, no pending choice.
  - `secrecyHelpers.tsx`: every 5 actions, when a board is shown, click "History", then its "Close". `check()` counts in `seen.history` the documents that have `.history`, and expects each `[data-card]` inside it to end with `#0`. At the end, `expect(guard.seen.history).toBeGreaterThan(0)`.
- [ ] **Step 2: Run them side by side.** `npx vitest run test/ui/demoBoards.test.tsx test/ui/secrecy.test.tsx test/ui/secrecy-people.test.tsx`. Expected: the demo tests FAIL; the secrecy games pass.
- [ ] **Step 3: Implement the boards** with `simulated(seats: Seat[], seed: number, fromTurn: number): MatchView`: a real match where `chooseAction` plays every seat, stopped at the first moment from turn `fromTurn` on when seat "0" is playing, no choice is pending, and `chooseAction` would attack a player or end the turn. `history` is seed 4 from turn 13; `sixHistory` is seed 11 from turn 31, with "Player" and "Computer 1" to "Computer 5".
- [ ] **Step 4: Prove that the secrecy test sees the panel.** Temporarily give the names their real card id in place of `#0`: the secrecy games must fail. Put it back.
- [ ] **Step 5: Look at it in Chrome.** `npm run dev`, then `/demo.html?board=history` and `?board=sixHistory`, at 1280x720 and at 850x390:
  - "Menu" and "History" do not overlap each other, a card or a name;
  - authority, trade and combat, and the main button stay visible beside the panel;
  - the heading of a turn stays in view while its lines scroll;
  - an enlarged card is whole and does not cover the name;
  - with real keys: Enter on "History", Tab, Escape;
  - in a real game against the computer (`/demo.html?app=1`): the panel follows while the computer plays, and stays put once scrolled up.
- [ ] **Step 6: Update the documents.**
  - `README.md`: add the two boards, and the first four points of Step 5, to "Checks in a real browser".
  - `docs/1v1-good-to-know.md`, in "Traps": the names in the history use copy number 0, and why; the panel has no backdrop, and closing goes through `onClickCapture`. Correct the number of tests.
  - `docs/good-to-know-ffa.md`, section 1: the owner has not used the history in a real game yet.
- [ ] **Step 7: Full check**, then commit: `test: open the history in whole games, and add demo boards`.

---

After Task 4, the last "done when" item is the owner's: open the history during a real game, and find what they were looking for.
