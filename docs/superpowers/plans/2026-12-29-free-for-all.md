# Free-for-all Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Free-for-all games for 3 to 6 players, each a person or the computer, on one shared screen, with 1v1 unchanged.

**Architecture:** Free-for-all is a second `ModeRules` object beside `standard`. The match records its mode, and one pure function decides whose view may be on screen. The board is split first, then its opponents area and main button get a version for several opponents.

**Tech Stack:** TypeScript 5, React 18, Vite 5, Vitest 1.6, boardgame.io 0.50.2, zod 4. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-29-free-for-all-design.md`. Read it with this plan; section numbers below refer to it. Known traps: `docs/1v1-good-to-know.md`.

## Global Constraints

- Paths are relative to `front/`. Run all commands from `front/`.
- No `as`, `as const`, non-null `!`, `any` or `<T>x`, tests included. ESLint enforces it.
- `src/engine/` imports nothing from React, boardgame.io, `src/match/`, `src/ai/` or `src/ui/`. `src/ai/` and `src/ui/` read the game only through views.
- A match stays plain JSON: no `Map`, `Set`, `Date`, class or function in it.
- `onChange` and `onView` of `useMatch.ts` never send a move.
- `SAVE_VERSION` stays 1. A save without a mode is a 1v1.
- Computers keep 300 ms per action.
- Existing tests keep their assertions. The only exceptions: tests that check the amount of a last attack, import paths moved by Task 1, and the list of demo boards in Task 10. Test helpers may change.
- A test below with an empty body or only comments is a title and its expected values: write the body, in the style of the full tests around it.
- Tests share no mutable state. Each builds its own game.
- No official artwork, and nothing from `star-realms-core-game`. No new package.
- Work on `feat/free-for-all`. Stage files by explicit path, never `git add -A`: `docs/screenshots/1000058778.jpg` must never be committed. Do not push.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- "Full check" means: `npx vitest run && npm run typecheck && npm run lint && npm run build`, all without errors.

## Review Focus

1. **A game resumed when every person is already out.** The "out" message comes back, and no computer plays until "Watch". Test in Task 4.
2. **The page closed during a computer's turn, with several people.** On resuming, no hand shows, the computer carries on, then "Pass to…". Test in Task 4.
3. **The opponent being previewed is knocked out, or a tap instead of a mouse.** The preview ends; a tap never leaves one behind. Test in Task 6.
4. **An attack of exactly 1.** `−` and `+` are both disabled, and "Send 1 to Bruno" works. Test in Task 7.
5. **Fewer players after typing names.** Typed names come back when the seat does, and removing the only person's seat makes seat 1 a person. Test in Task 9.

## Files

| File | Responsibility |
|---|---|
| `src/engine/modes/shared.ts` (new) | What modes share: everyone for themselves, next player, winner |
| `src/engine/modes/standard.ts` | 1v1's differences only |
| `src/engine/modes/freeForAll.ts` (new) | Free-for-all's differences only |
| `src/engine/modes/index.ts` (new) | `rulesOf` |
| `src/engine/targets.ts` (new) | `attackablePlayers`, `targetableBases`, moved from `standard.ts` |
| `src/match/shown.ts` (new) | Whose view may be on screen |
| `src/ui/Market.tsx`, `PlayerPiles.tsx`, `Middle.tsx`, `MainButton.tsx`, `useUndoKeys.ts` (new) | Parts taken out of `Board.tsx` |
| `src/ui/OpponentTop.tsx` (new) | One opponent's hidden hand and bases |
| `src/ui/OpponentList.tsx`, `.css` (new) | The list of opponents |
| `src/ui/display.ts` (new) | Which opponent is on display |
| `src/ui/AttackButton.tsx`, `.css` (new) | The main button with several opponents |
| `src/ui/OutScreen.tsx` (new) | "You are out" |
| `src/ui/FreeForAllForm.tsx`, `.css` (new) | The third form of the start screen |

---

### Task 1: The rules of free-for-all

**Files:**
- Create: `src/engine/modes/shared.ts`, `src/engine/modes/freeForAll.ts`, `src/engine/modes/index.ts`, `src/engine/targets.ts`, `test/engine/free-for-all.test.ts`
- Modify: `src/engine/types.ts`, `src/engine/modes/standard.ts`, `src/engine/setup.ts`, `src/engine/actions.ts`, `src/engine/view.ts`, `src/engine/turn.ts`, `src/engine/effects.ts`, `src/engine/index.ts`, `src/ui/describe.ts`
- Test: also `test/engine/helpers.ts`, `test/engine/simulate.ts`, `test/engine/whole-games.test.ts`, imports of `combat.test.ts` and `turn.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export type GameMode = "standard" | "freeForAll";     // GameState.mode: GameMode
// GameEvent gains: { type: "eliminated"; player: PlayerId }
export interface ModeRules {
  /** How many can play. */
  seats: { min: number; max: number };                // standard 2-2, freeForAll 3-6
  /** Copies of the 80 trade cards and of the 10 Explorers. */
  marketCopies(players: number): number;              // freeForAll: 2 from 5 players on; otherwise 1
  /** Called once for a player who has just reached 0 authority. */
  defeated(state: GameState, player: PlayerId, events: GameEvent[]): void; // standard: does nothing
  // setup, attackTargets, nextPlayer, winners: unchanged
}
```

- Produces: `rulesOf(mode: GameMode): ModeRules` from `engine/modes`; `playersAllowed(mode: GameMode): { min: number; max: number }` and the type `GameMode` from `engine/index.ts`; `attackablePlayers` and `targetableBases` from `engine/targets.ts`, unchanged.
- Produces, in `test/engine/helpers.ts`:

```ts
/** Like game(), with `count` players in "freeForAll" mode. `authority`, `hands`,
 *  `decks`, `discards` and `basesOf` are by player; authority is 50 unless given. */
export function freeForAll(count: number, patch?: Pick<GamePatch, "first" | "hand" | "bases" | "tradeRow" | "trade" | "combat"> & {
  authority?: Record<PlayerId, number>;
  hands?: Record<PlayerId, string[]>; decks?: Record<PlayerId, string[]>;
  discards?: Record<PlayerId, string[]>; basesOf?: Record<PlayerId, string[]>;
}): GameState;
```

- Produces, in `simulate.ts`: `newGame(seed, players = 2)`, `simulate(seed, choose, onStep?, maxTurns?)` and `replay(seed, actions, players = 2)`. The number of players of `simulate` is the number of choosers; more than 2 means `freeForAll`.

- [ ] **Step 1: Write the failing tests** in `free-for-all.test.ts`.

```ts
test.each([3, 4, 5, 6])("%i players: 50 authority, hands of 3, 4, then 5", (count) => {
  const s = createGame({ mode: "freeForAll", playerIds: ids(count) }, 7);
  const first = Number(s.turn.active);
  const hands = s.players.map((_, i) => s.players[(first + i) % count]?.hand.length);
  expect(hands).toEqual([3, 4, 5, 5, 5, 5].slice(0, count));
  expect(s.sides.map((side) => side.authority)).toEqual(Array(count).fill(50));
});
test.each([[3, 120], [4, 130], [5, 230], [6, 240]])("%i players use %i cards, all different", (count, total) => {
  const cards = allCards(createGame({ mode: "freeForAll", playerIds: ids(count) }, 7));
  expect(cards).toHaveLength(total);
  expect(new Set(cards).size).toBe(total);
});
test("combat can be split over players and bases", () => {
  // combat 12; player "1" has Blob Wheel (defense 5); attack that base, then "1" for 3, then "2" for 4
  // -> combat 0, "1" at 47, "2" at 46
});
test("an outpost protects only its owner", () => {
  // "1" has War World: attacking "1" is refused with "An outpost is in the way", attacking "2" works
});
test("a player at 0 is out: all their cards leave, Explorers to their own pile", () => {
  const s0 = freeForAll(3, {
    combat: 9, authority: { "1": 5 }, hands: { "1": ["scout", "explorer"] }, decks: { "1": ["viper"] },
    discards: { "1": ["cutter"] }, basesOf: { "1": ["blobWheel"] },
  });
  const cards = allCards(s0).sort();
  const result = applyAction(s0, "0", { type: "attackPlayer", target: "1", amount: 5 });
  if (!result.ok) throw new Error(result.reason);
  const { state: s, events } = result;
  expect(player(s, "1")).toMatchObject({ hand: [], deck: [], discard: [], inPlay: [], pendingDiscards: 0 });
  expect(s.scrapHeap.map((c) => defOf(c).id).sort()).toEqual(["blobWheel", "cutter", "scout", "viper"]);
  expect(s.explorers).toHaveLength(s0.explorers.length + 1);
  expect(allCards(s).sort()).toEqual(cards);
  expect(events).toEqual([
    { type: "attacked", player: "0", target: "1", amount: 5 },
    { type: "eliminated", player: "1" },
  ]);
  expect(s.turn.active).toBe("0");
  expect(player(s, "0").combat).toBe(4);
  expect(s.result).toBeNull();
});
test("discards still owed are forgotten", () => {});      // pendingDiscards 2 on "1", knock out -> 0
test("a player who is out is skipped and cannot be targeted", () => {
  // after the knock-out of "1": attackPlayer on "1" refused with "This player cannot be attacked";
  // endTurn -> "2" is active; endTurn -> "0"
});
test("a discard asks who with two opponents left, not with one", () => {
  // play an opponentDiscards ship: choice pickPlayer, eligible ["1", "2"]; with "1" out: no choice, "2" owes 1
});
test("destroying a base offers those of every opponent, outposts first for each", () => {});
// Missile Mech; "1" has War World and Blob Wheel, "2" has Blob Wheel -> eligible: War World of "1", Blob Wheel of "2"
test("the last one left wins, after the cards of the other are scrapped", () => {
  // three players, "1" already at 0; knocking out "2" -> result.winners ["0"], "2" has no card left,
  // events: attacked, eliminated, won
});
test.each([[9, 5, 5], [4, 5, 4]])("with %i combat against %i authority, the attack offered is %i", (combat, authority, amount) => {
  const legal = legalActions(freeForAll(3, { combat, authority: { "1": authority } }), "0");
  expect(legal).toContainEqual({ type: "attackPlayer", target: "1", amount });
});
test("1v1 offers no more than what wins, and still accepts more", () => {
  // game({ combat: 60 }): the attack offered is 50; an attack of 60 is accepted, ends the game,
  // reports only "attacked" and "won", and leaves the loser's cards where they are
});
```

- [ ] **Step 2: Run** `npx vitest run test/engine/free-for-all.test.ts`. Expected: FAIL, `freeForAll` is not a mode.
- [ ] **Step 3: Move the shared rules.** `shared.ts` holds starting authority, sides of one, `attackTargets`, `nextPlayer`, `winners` and `isDefeated`; `standard.ts` keeps its seats, hand sizes, one copy, and an empty `defeated`. Update imports.
- [ ] **Step 4: Implement `freeForAll`.** `defeated` goes through `scrapCard()` for hand, deck, discard pile and cards in play, with a throwaway event list, because the log does not name these cards, then forgets `pendingDiscards` and pushes `eliminated`. In `createGame`, the numbered copies run from 1 to `quantity * marketCopies`. In `attackPlayer()`: subtract, push `attacked`, then, when the target's side is at 0 or less, call `defeated`; then check `winners`. In `legalActions()`, the amount is `Math.min(combat, authority of the target's side)`. `describeEvent()` in `src/ui/describe.ts` gives `` `${name} is out` ``; check it with one test on `GameLog` in `test/ui/controls.test.tsx`.
- [ ] **Step 5: Generalise the simulation helpers.** `checkCards` expects the cards of `newGame(seed, players)` for that number of players. `checkNumbers` lets a side of `freeForAll` be at 0 or less, but then its players hold no card, owe no discard, are neither `mustAct` nor active, and are in no `attackTargets`. `checkSecrecy` collects the card ids of a view with one regular expression pass into a `Set` (one `includes` per hidden card is too slow with 240 cards). Add to `whole-games.test.ts`: for 3, 4, 5 and 6 players, seeds 1 to 15 with random choosers, `checkInvariants` after every action, and the same actions replayed give the same state.
- [ ] **Step 6: Full check.** Expected: all pass, with no existing assertion changed except amounts of a last attack.
- [ ] **Step 7: Commit** `feat: add the rules of free-for-all`.

---

### Task 2: The computer against several opponents

**Files:**
- Modify: `src/ai/chooseAction.ts`
- Test: `test/ai/chooseAction.test.ts`, `test/ai/self-play.test.ts`, `test/ai/strength.test.ts`

**Interfaces:**
- Consumes: `freeForAll()`, `simulate()` from Task 1.
- Produces: `chooseAction(view: GameView): Action`, unchanged signature.

- [ ] **Step 1: Write the failing tests**, in a `describe("several opponents")`.

```ts
test("it attacks the leader, not the weakest", () => {});            // 3 players, combat 3, "1" at 20, "2" at 40 -> target "2", amount 3
test("a tie goes to the next one in turn order", () => {});          // you are "1" of 4, all at 50 -> "2"
test("it goes round the table for a tie", () => {});                 // you are "2" of 3, all at 50 -> "0"
test("it knocks out who it can, with no more than needed", () => {});// combat 6, "1" at 4, "2" at 40 -> { target: "1", amount: 4 }
test("a leader behind an outpost: the next one in the same order", () => {}); // "2" at 40 with an outpost too strong, "1" at 20 -> "1"
test("a discard goes to the leader, or to who it can knock out", () => {});
test("it destroys an outpost of the leader before a dearer one elsewhere", () => {});
test("it destroys an outpost elsewhere before a plain base of the leader", () => {});
test.each([[3, 15, true], [3, 16, false], [6, 30, true], [6, 31, false]])(
  "with %i players on turn %i, buying an Explorer is %s", () => {});  // only the Explorer is affordable
```

Self-play: for 3, 4, 5 and 6 players, seeds 1 to 50, `checkInvariants` after every action, `result` is not null. Fairness: over seeds 1 to 100 with six computers, count which seat, and which place in turn order (0 = who started), is out first; no count exceeds 33. Strength: one computer among three random players, its seat being `seed % 4`, wins at least 75 of 100 games.

- [ ] **Step 2: Run** `npx vitest run test/ai`. Expected: the new targeting tests FAIL.
- [ ] **Step 3: Implement.** Keep `opponentsOf` (weakest first) for `planWin`. Add `byThreat(view: GameView): PlayerView[]`: undefeated opponents, most authority first, ties by distance in turn order after you.
  - `attackPlayer` and the `pickPlayer` answer use `byThreat`; the latter prefers `planWin(view)?.target`.
  - `attackBases`, in this order, each trying the first of `byThreat` before all opponents: affordable outposts, `scrapForOutpost`, other bases. The `destroyBase` answer without a winning plan does the same: the leader's eligible bases, else all.
  - Explorers: `view.turnNumber <= 5 * view.players.length`.
- [ ] **Step 4: Full check.** Expected: pass. If fairness or strength fails, report the counts; do not lower the limits.
- [ ] **Step 5: Commit** `feat: make the computer play against several opponents`.

---

### Task 3: Matches and saves know their mode

**Files:**
- Modify: `src/match/match.ts`, `src/match/saves.ts`, `src/ui/App.tsx`, `src/ui/demoBoards.ts`
- Test: `test/match/match.test.ts`, `test/match/saves.test.ts`, `test/match/helpers.ts`

**Interfaces:**
- Consumes: `GameMode`, `playersAllowed()` from Task 1.
- Produces: `MatchSetup.mode: GameMode`; `setupProblem(setup: MatchSetup): string | null` in `match.ts`; `createMatch(setup)` throws an `Error` with that text; `SaveEntry` (usable) gains `mode: GameMode`.
- Produces, in test helpers: `setupOf()` defaults to `mode: "standard"`; `seatsOf(kinds: string): Seat[]`, where `"hcc"` gives a person "Ann" and computers "Computer 1", "Computer 2" (people in order: Ann, Bob, Cy, Dee, Eli, Flo).

- [ ] **Step 1: Write the failing tests.**

```ts
test.each([
  ["standard", "h"], ["standard", "hhh"], ["freeForAll", "hc"], ["freeForAll", "hhhhhhh"],
  ["standard", "cc"], ["freeForAll", "ccc"],
])("a %s match of %s is refused", () => {});                       // createMatch throws
test("a knock-out cannot be undone, what follows can", () => {
  // three people, one play before the knock-out: after it canUndo and canRedo are false, undo is refused;
  // then one more action: canUndo is true, and undoing it leads back to just after the knock-out
});
test("a knock-out that follows an undo clears redo", () => {});
test("a save without a mode opens as 1v1", () => {});              // delete setup.mode from the stored JSON; load().setup.mode === "standard", same state
test("a free-for-all resumed at any point continues identically", () => {}); // 4 players, same form as the existing 1v1 test
test("undo after a knock-out survives a reload", () => {});
test("a save with impossible seats is listed as unusable", () => {}); // freeForAll with 2 seats; list() gives usable: false, load() null
```

- [ ] **Step 2: Run** `npx vitest run test/match`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `advance()`, `closed` is also true when `events` holds an `eliminated`. In the schema, `mode: z.enum(["standard", "freeForAll"]).default("standard")`; `readSave` returns null when `setupProblem` is not null. `viewMatch` passes the mode on. `App` and `demoBoards` create `standard` matches for now.
- [ ] **Step 4: Full check**, then **commit** `feat: record the mode of a match`.

---

### Task 4: Whose hand is on screen

This is the task where a mistake shows someone's hand.

**Files:**
- Create: `src/match/shown.ts`, `src/ui/OutScreen.tsx`, `test/match/shown.test.ts`, `test/ui/sharing.test.tsx`
- Modify: `src/match/useMatch.ts`, `src/ui/App.tsx`, `src/ui/Board.tsx`, `src/ui/Board.css`
- Test: also `test/ui/computer-failure.test.tsx`

**Interfaces:**
- Consumes: `setupOf`, `seatsOf` from Task 3.
- Produces, in `shown.ts`:

```ts
/** own: the player's view. table: from their seat, without any hand. pass: "Pass to" them. */
export interface Shown { kind: "own" | "table" | "pass"; player: PlayerId }
/** `present`: the last person who confirmed being in front of the screen. */
export function whatToShow(view: MatchView, present: PlayerId | null): Shown;
/** Every hand hidden, no legal action, no choice, no main button, no undo or redo. */
export function withoutHands(view: MatchView): MatchView;
/** Whether no person is left in a game that goes on. */
export function everyPersonOut(view: MatchView): boolean;
```

- `whatToShow` reads only what every view holds: seats, authority, `waitingFor`, `result`. Its rules, in order:
  1. One person in the match: `own` for them, except `table` from them when they are out and the game goes on. A lost 1v1 looks as it does today.
  2. `waitingFor` is a person: `own` if they are `present`; otherwise `pass`, or `table` from `present ?? waitingFor` once there is a result.
  3. `waitingFor` is a computer: `table` from `present`; if null, from the next person still in the game in turn order after `waitingFor`, or from the first person when all are out.
- Produces: `useMatch` returns `{ view, shown, handlers, busy, out, confirm, watch, notSaved, refusal }`. `view` is `withoutHands` of that seat's view unless `shown.kind` is `own`. `confirm()` makes `shown.player` present. `out: boolean` is `everyPersonOut(view)` until `watch()` is called; while `out`, no computer plays and `busy` is false.
- Produces: `OutScreen(props: { alone: boolean; onWatch(): void; onNewGame(): void })`, a dialog like `EndScreen`. Title "You are out" when `alone`, otherwise "Everyone is out". Buttons "Watch" and "New game".

- [ ] **Step 1: Write the failing tests** of `shown.test.ts`: one row per case, with `waitingFor`, `present`, who is out, result, and the expected `Shown`.

| Seats | Waiting for | Present | Out | Result | Expected |
|---|---|---|---|---|---|
| hc (1v1) | 1 | null | | | own 0 |
| hcc | 1 | null | 0 | | table 0 |
| hcc | 1 | null | 0, 2 | won by 1 | own 0 |
| hc (1v1) | 1 | null | 0 | won by 1 | own 0 |
| hh (1v1) | 1 | 0 | | | pass 1 |
| hh (1v1) | 1 | 1 | | | own 1 |
| hhc | 2 | 1 | | | table 1 |
| hhc | 0 | 1 | | | pass 0 |
| hhc | 0 | 0 | 1 | | own 0 |
| hhc | 0 | null | 1 | | pass 0 |
| chcch | 2 | null | | | table 4 |
| chcch | 2 | null | 4 | | table 1 |
| hhc | 2 | 1 | 0, 1 | | table 1 |
| hhc | 2 | null | 0, 1 | | table 0 |
| hhcc | 0 | 1 | 1 | won by 0 | table 1 |

Also: `withoutHands` leaves no hand in any player and no legal action, whoever's view it is given.

- [ ] **Step 2: Write the failing screen tests** in `sharing.test.tsx`, through `openApp` with saved matches and fake timers.

```ts
test("two people and a computer: no hand while the computer plays", () => {});
// after Ann ends her turn: "Pass to Bob"; Bob confirms and ends his turn: no hand, the text
// "Computer 1 is playing" in "Your hand", Bob's bases at the bottom; then "Pass to Ann"
test("the last person left is not asked to pass to themselves", () => {}); // hhc, Bob out, Ann present -> her hand comes back by itself
test("resumed during a computer's turn: no hand, it carries on, then Pass to", () => {});
test("alone and out: You are out, and the computers wait", () => {});     // 5 s go by: the save has no new action; Watch -> it has
test("several people, all out: Everyone is out", () => {});
test("resumed when out: the message again, and the computers wait", () => {});
test("New game from the message keeps the match in the list", () => {});
test("a computer that fails ends its own turn, and the next player goes on", () => {}); // hcc, in computer-failure.test.tsx
test("watching to the end shows who won", () => {});                       // computerDelayMs 0, no hand on the way
```

- [ ] **Step 3: Run** both files. Expected: FAIL.
- [ ] **Step 4: Implement.** `useMatch` keeps the latest view of every seat as the clients report them, and picks from those; `present` and "watching" live in the hook. The same view object is returned until the match or `shown` changes. `App` uses `shown.kind === "pass"` for `PassScreen` and `out` for `OutScreen`; its own `shared` and `present` go. In `Board`, when your `hand` is null and there is no result, the hand area says `` `${name of game.waitingFor} is playing` ``. Remove `playerShown()`.
- [ ] **Step 5: Full check.** Expected: every test of `app.test.tsx` passes unchanged.
- [ ] **Step 6: Commit** `feat: show a hand only to its owner in mixed matches`.

---

### Task 5: Split the board

No change for the player, and no test changes.

**Files:**
- Create: `src/ui/Market.tsx`, `src/ui/PlayerPiles.tsx`, `src/ui/Middle.tsx`, `src/ui/OpponentTop.tsx`, `src/ui/MainButton.tsx`, `src/ui/useUndoKeys.ts`
- Modify: `src/ui/Board.tsx`, `src/ui/offers.ts`

**Interfaces:**
- Produces:

```ts
type Offered = (card: CardId) => Pick<ComponentProps<typeof CardFace>, "glow" | "selected" | "dimmed" | "onClick">;
Market(props: { game: GameView; offered: Offered })                      // Explorers, trade row, trade deck
PlayerPiles(props: { player: PlayerView; owner: string; onOpen(): void }) // owner: "Your" or "Bob's"
Middle(props: { game: GameView; cardInPlay(card: InPlayCard): ReactNode }) // played cards and pools
OpponentTop(props: { player: PlayerView; name: string; cardInPlay(card: InPlayCard): ReactNode })
MainButton(props: { game: GameView; onPress(event: MouseEvent, label: string, action: Action): void })
useUndoKeys(options: { enabled: boolean; canUndo: boolean; canRedo: boolean; undo(): void; redo(): void }): void
isBase(card: InPlayCard): boolean                                        // moves to offers.ts, shared by these parts
```

- [ ] **Step 1: Run** `npx vitest run test/ui` and note the number of tests. Expected: all pass.
- [ ] **Step 2: Move the code**, keeping every class name, label, order in the document and comment. `Board.tsx` keeps the guards, open windows, picking, zoom and the grid, and ends under 260 lines.
- [ ] **Step 3: Full check.** Expected: the same number of tests, all passing, and `git diff --stat -- test` is empty.
- [ ] **Step 4: Commit** `refactor: split the board into parts`.

---

### Task 6: One opponent on display, the others in a list

**Files:**
- Create: `src/ui/display.ts`, `src/ui/OpponentList.tsx`, `src/ui/OpponentList.css`, `test/ui/display.test.ts`, `test/ui/opponents.test.tsx`
- Modify: `src/ui/Board.tsx`, `src/ui/Board.css`, `src/ui/App.tsx`, `src/ui/demo.tsx`, `src/ui/icons.tsx`
- Test: also `test/ui/helpers.tsx`

**Interfaces:**
- Consumes: `OpponentTop`, `PlayerPiles` from Task 5.
- Produces, in `display.ts`:

```ts
export interface Kept {
  byPerson: Record<PlayerId, PlayerId>;                      // on their own turn
  watching: { turn: number; player: PlayerId } | null;       // during someone else's turn
}
export const NOTHING_KEPT: Kept;
/** The other players, in turn order starting after you. */
export function opponentsInOrder(game: GameView): PlayerView[];
export function onDisplay(game: GameView, kept: Kept): PlayerId;
export function keep(game: GameView, kept: Kept, player: PlayerId): Kept;
/** For the parent of the board, so that it survives "Pass to…". */
export function useDisplay(game: GameView): { display: PlayerId; onKeep(player: PlayerId): void };
```

- `onDisplay`: on your turn (`game.active === game.you`), `byPerson[you]` if still in the game. On another's turn, `watching.player` if `watching.turn === game.turnNumber` and they are still in the game, otherwise `game.active`. In every other case, the first of `opponentsInOrder` still in the game, or simply the first when none is.
- `Board` gains the props `display: PlayerId` and `onKeep(player: PlayerId): void`.
- Produces: `OpponentList(props: { opponents: PlayerView[]; game: GameView; names: Record<PlayerId, string>; display: PlayerId; onPreview(player: PlayerId | null): void; onKeep(player: PlayerId): void })`.
- Test helpers: `showBoard`, `showView` and `playBoard` hold the display with `useDisplay`. Add `showTable(state: GameState, seats: string, you?: PlayerId)`, the same as `showBoard` for a free-for-all.

- [ ] **Step 1: Write the failing tests** of `display.test.ts`: the kept one on your turn; the next in turn order without a choice; you are "1" of 3, so the order is "2", "0"; the active computer on its turn; a choice made then is forgotten at `turnNumber + 1`; a choice made on your turn is still there two turns later; each person has their own; the kept one is out, so the next in turn order; all opponents are out, so the first.
- [ ] **Step 2: Write the failing tests** of `opponents.test.tsx`.

```ts
test("the list names every opponent in turn order, with what matters", () => {
  // you "1" of 4; region "Opponents"; names of its buttons, in order:
  // "Computer 2: 50 authority, on display"
  // "Computer 3: 41 authority, 2 bases, protected by an outpost, must discard a card"
  // "Ann: out" (disabled)
});
test("only the one on display has bases and piles on the table", () => {});
test("hovering shows another opponent, marked Preview, until the mouse leaves the list", async () => {});
test("clicking keeps that opponent", async () => {});               // still there after the mouse leaves
test("a tap keeps, without a preview", () => {});                    // pointerenter with pointerType "touch": no "Preview"
test("a preview ends when that player is out", () => {});            // update() with them at 0 while hovered
test("a row glows when the player or one of their bases can be attacked", () => {}); // label ends with ", can be attacked"
test("hovering does not rebuild the cards of the one on display", async () => {});
// hover the row of the one on display: their base is the same DOM element before and after
test("a base of the one on display can be attacked after a click on the row", async () => {});
test("the choice survives Pass to…", () => {});                      // through openApp, "hhc"
test("with one opponent there is no list", () => {});
test("with one of two opponents out, the list stays", () => {});
```

- [ ] **Step 3: Run** `npx vitest run test/ui/display.test.ts test/ui/opponents.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implement.** With more than two players, `<main>` gets the class `board--several` and this grid, so that the piles of the one on display join the top row:

```css
.board--several {
  grid-template:
    "top    top    list" calc(8.3 * var(--u))
    "market market list" calc(16.8 * var(--u))
    "bases  middle panels" calc(8.8 * var(--u))
    "bases  hand   main" minmax(0, 1fr)
    / calc(18.3 * var(--u)) minmax(0, 1fr) calc(16 * var(--u));
}
```

  Your panel goes to `panels`, your piles above the main button in `main`. Rows are `<button>`s sharing the height, at most `5.2 * var(--u)` each. Preview: `onPointerEnter` when `pointerType === "mouse"`, cleared by `onPointerLeave` of the list, by a click, or when the previewed player is out. The top row gets a dashed frame and the text "Preview". Long names are cut with an ellipsis. Add a `shield` glyph to `icons.tsx`.
- [ ] **Step 5: Full check**, then **commit** `feat: put one opponent on display and list the others`.

---

### Task 7: The attack button with several opponents

**Files:**
- Create: `src/ui/AttackButton.tsx`, `src/ui/AttackButton.css`, `test/ui/attack.test.tsx`
- Modify: `src/ui/Board.tsx`, `src/ui/useSendOnce.ts`

**Interfaces:**
- Consumes: `display` and `showTable` from Task 6, `MainButton` from Task 5.
- Produces: `useSendOnce` also returns `mayOpen(event: MouseEvent, label: string): boolean`: false for the second click of a double click whose first one sent something under another label, by the same rule as `sendFromMainButton`.
- Produces: `AttackButton(props: { game: GameView; names: Record<PlayerId, string>; display: PlayerId; position: string; mayOpen(event: MouseEvent, label: string): boolean; onPress(event: MouseEvent, label: string, action: Action): void })`.
- `Board` uses it when `mainButton` is `"attack"` and the match has more than two players; `MainButton` otherwise.

- [ ] **Step 1: Write the failing tests.** "Bob" is on display unless said otherwise.

```ts
test("the first click shows the amount and sends nothing, the second sends it all", async () => {
  // combat 9: "Attack Bob" -> "Send 9 to Bob"; then sent: { type: "attackPlayer", target: "1", amount: 9 }
});
test("a double click is a full attack", async () => {});             // user.dblClick
test("less can be sent, the rest stays", async () => {});            // two clicks on "Less" -> "Send 7 to Bob" -> amount 7, 2 combat left
test("never more than what knocks the player out", async () => {});  // combat 9, Bob at 7: "Send 7 to Bob", "More" disabled
test("with 1 to send, neither Less nor More", async () => {});       // both disabled, "Send 1 to Bob" sends 1
test("protected, with someone else to attack: Pick a target, and End turn above", async () => {});
// "Pick a target" is disabled; "End turn" sends endTurn
test("nobody can be attacked: End turn", () => {});
test("with one opponent left, one click sends", async () => {});     // 3 players, one out: "Attack Bob" sends at once
test.each(["Escape", "Undo", "another row", "a card in play"])("%s closes the amount without sending an attack", () => {});
test("a double click on Play all does not open the attack", () => {}); // detail 2 on "Attack Bob" within 500 ms: still "Attack Bob"
test("a third fast click after Send does nothing", () => {});        // detail 3 on whatever the button has become
test("holding Enter opens the amount and stops there", () => {});
test("holding Enter on Less goes on", () => {});
test("the keyboard stays on the button after the first press", async () => {}); // same element focused, then Enter sends
```

- [ ] **Step 2: Run** `npx vitest run test/ui/attack.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The amount is state tied to `position` and `display`: when either changes, it is closed. It starts at the `amount` of the legal attack, which is also the maximum. The same `<button>` element serves "Attack" and "Send". `Less` and `More` are the labels of `−` and `+`, inside an element with `REPEATS`. A pointer press outside the button and the amount, or Escape, closes it. "Send" goes through `onPress`, so the existing guards apply.
- [ ] **Step 4: Full check**, then **commit** `feat: let a player choose who to attack and with how much`.

---

### Task 8: Choices that involve several opponents

**Files:**
- Modify: `src/ui/ChoicePanel.tsx`, `src/ui/ChoicePanel.css`
- Test: `test/ui/choices.test.tsx`

**Interfaces:**
- Consumes: `showTable` from Task 6. `ChoicePanel` keeps its props.

- [ ] **Step 1: Write the failing tests.**

```ts
test("several opponents: the panel lays out every base that can be destroyed, with its owner", async () => {
  // "1" (on display) and "2" each have Blob Wheel; group "Bases you can destroy": two cards, captions "Bob" and "Cy";
  // picking Cy's and confirming sends pickCards with that copy
});
test("a base on display can still be picked on the table", async () => {}); // same choice; it shows as selected in both places
test("many bases stay inside the panel", () => {});                  // 12 bases: the small size of the existing LARGE_CARDS rule
test("choosing who discards names each opponent and their authority", async () => {}); // buttons "Bob (50)", "Cy (32)"
```

- [ ] **Step 2: Run** `npx vitest run test/ui/choices.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, only when the game has more than two players. Bases are laid out like discarded cards, in turn order starting after you. A laid-out card does not count when choosing the top or bottom of the board.
- [ ] **Step 4: Full check**, then **commit** `feat: show every opponent's bases in choices`.

---

### Task 9: Start a free-for-all

**Files:**
- Create: `src/ui/FreeForAllForm.tsx`, `src/ui/FreeForAllForm.css`, `test/ui/start.test.tsx`
- Modify: `src/ui/names.ts`, `src/ui/StartScreen.tsx`, `src/ui/StartScreen.css`, `src/ui/App.tsx`
- Test: also `test/ui/names.test.ts`

**Interfaces:**
- Consumes: `MatchSetup.mode`, `SaveEntry.mode`, `playersAllowed`.
- Produces: `namedSeats(seats: Seat[]): Seat[]` in `names.ts`: blank people become `Player ${seat}`, computers `Computer ${n}` counted among computers, names are cut at 20 characters, and equal names get their seat number until all differ. `seatNames(first, second)` keeps its signature and results.
- Produces: `StartScreen`'s `onStart(setup: Pick<MatchSetup, "mode" | "seats">): void`.
- Produces: `FreeForAllForm(props: { onStart(seats: Seat[]): void })`.

- [ ] **Step 1: Write the failing tests.**

```ts
// names.test.ts, with people written as strings and "*" for a computer
["", "*", "", "*"]             -> ["Player 1", "Computer 1", "Player 3", "Computer 2"]
["Ana", "*", "Ana"]            -> ["Ana (1)", "Computer 1", "Ana (3)"]
["Computer 1", "*", "Bob"]     -> all different
["Ana", "Ana", "Ana (1)"]      -> all different

// start.test.tsx
test("it opens with one person and three computers, and starts that game", async () => {
  // group "Free-for-all"; press "Start": the save has mode "freeForAll", seats Player 1, Computer 1, 2, 3
});
test("3 to 6 players", async () => {});                               // "Fewer players" disabled at 3, "More players" at 6
test("each seat can be a person or a computer, with a name", async () => {}); // "Name of player 2" appears only for a person
test("the last person cannot become a computer", async () => {});     // their "Computer" button is disabled
test("removing the only person's seat makes seat 1 a person", async () => {}); // 4 players, only seat 4 a person, then 3
test("a name comes back with its seat", async () => {});              // type at seat 5, go to 4, back to 5
test("Enter in a name starts the game", async () => {});
test("the list shows the mode and every name", () => {});             // "Free-for-all: Ann, Computer 1, Computer 2"; 1v1 stays "Ann and Bob"
```

- [ ] **Step 2: Run** `npx vitest run test/ui/start.test.tsx test/ui/names.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Each seat is a row: its number, a group of two buttons "Person" and "Computer" with `aria-pressed`, then the name field or the computer's name. Added seats are computers. The two old forms are stacked in the first column, the new one is the second, saves are the third. Names of a free-for-all wrap in the list instead of being cut.
- [ ] **Step 4: Look at it** with `npm run dev`, in the built-in browser at 1280x720 and 850x390, with 6 players (3 of them people) and 8 saved games. Nothing is cut and only the list scrolls.
- [ ] **Step 5: Full check**, then **commit** `feat: start a free-for-all from the start screen`.

---

### Task 10: The whole game, checked

**Files:**
- Create: `test/ui/secrecy.test.tsx`
- Modify: `src/ui/demoBoards.ts`, `test/ui/demoBoards.test.tsx`, `docs/1v1-good-to-know.md`, CSS files where the layout needs it

**Interfaces:**
- Consumes: everything above. Demo boards `three`, `six`, `sixCrowded` (six players; the one on display and you with 6 bases each, 10 cards in hand, 20-character names, one player out).

- [ ] **Step 1: Write the secrecy test**, through `openApp` with `computerDelayMs: 0`. For all 7 mixes of 3 seats with a person, and for `hhcccc`, `chchch` and `hhhhhh`: play with the buttons (first answer to a choice, otherwise the main button, "Show my hand" on a pass screen) until someone is out, and for 30 more actions. Follow the match by applying each action newly added to the save. After every action, no element's `data-card` is a card in the hand of anyone but the person who last pressed "Show my hand", or the only person; and while a pass screen shows, there is no `data-card` at all. Move the "first answer" helper of `app.test.tsx` to `appHelpers.tsx` to share it. Timeout: 60 s per mix.
- [ ] **Step 2: Run** `npx vitest run test/ui/secrecy.test.tsx`. Expected: PASS. Then make `whatToShow` return `own` in rule 3, run again, and see it FAIL; restore it.
- [ ] **Step 3: Add the demo boards** and extend the list in `demoBoards.test.tsx`.
- [ ] **Step 4: Look at the boards** at 1280x720 and 850x390, in the built-in browser: `demo.html?board=three`, `six`, `sixCrowded`. Everything is visible and clickable; "Send 12 to" with a 20-character name fits; the preview frame, the amount and "Pick a target" cover nothing that is needed. Compare `middle` and `crowded` with `main`: 1v1 looks the same.
- [ ] **Step 5: Play on the production build** (`npm run build && npm run preview`): one six-player game to its end with one person and five computers, and one `hhc` game until someone is out. Include a preview, a split attack, an undo, a reload in the middle, "Watch". No error in the console.
- [ ] **Step 6: Update `docs/1v1-good-to-know.md`.** Section 5 becomes "Adding a mode": the files a mode touches, what Hunter would change, and the traps met during this work. Remove "The loser's authority can show below zero", and update the number of tests.
- [ ] **Step 7: Full check**, then **commit** `test: check free-for-all on screen from start to end`.

Left for the owner, as in section 10 of the spec: one game against computers only, and one with at least two people.
