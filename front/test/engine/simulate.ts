import { applyAction, legalActions } from "../../src/engine/actions";
import { CARD_DEFS, defOf } from "../../src/engine/cards";
import { nextRandom } from "../../src/engine/rng";
import { createGame } from "../../src/engine/setup";
import type {
  Action,
  CardId,
  GameEvent,
  GameState,
  GameView,
  PlayerId,
} from "../../src/engine/types";
import { viewFor } from "../../src/engine/view";
import { mustAct } from "../../src/engine/zones";
import { allCards } from "./helpers";

export type Chooser = (view: GameView, rng: number) => Action;

export interface PlayedAction {
  player: PlayerId;
  action: Action;
}

export interface Step extends PlayedAction {
  before: GameState;
  after: GameState;
  events: GameEvent[];
}

export function newGame(seed: number): GameState {
  return createGame({ mode: "standard", playerIds: ["0", "1"] }, seed);
}

/** Applies one action of a simulated game; throws when it is refused. */
function step(
  seed: number,
  before: GameState,
  { player, action }: PlayedAction,
): Step {
  const result = applyAction(before, player, action);
  if (!result.ok)
    throw new Error(
      `Seed ${seed}: ${JSON.stringify(action)} of player ${player} was refused: ${result.reason}`,
    );
  const { state: after, events } = result;
  return { player, action, before, after, events };
}

/**
 * Plays the game of `seed` until it is over, or until turn `maxTurns` has
 * ended. The choosers draw from their own random stream, not the game's.
 */
export function simulate(
  seed: number,
  choose: Record<PlayerId, Chooser>,
  onStep?: (state: GameState) => void,
  maxTurns = 400,
): { state: GameState; actions: PlayedAction[] } {
  let state = newGame(seed);
  let stream = (seed ^ 0x9e3779b9) >>> 0;
  const actions: PlayedAction[] = [];
  while (!state.result && state.turn.number <= maxTurns) {
    const player = mustAct(state);
    const chooser = choose[player];
    if (!chooser) throw new Error(`No chooser for player ${player}`);
    const draw = nextRandom(stream);
    stream = draw.rng;
    // A generator state of its own for each call, so that no two calls overlap.
    const rng = Math.floor(draw.value * 2 ** 32);
    const action = chooser(viewFor(state, player), rng);
    state = step(seed, state, { player, action }).after;
    actions.push({ player, action });
    onStep?.(state);
  }
  return { state, actions };
}

/** Plays recorded actions again, from the start of the game of `seed`. */
export function replay(seed: number, actions: PlayedAction[]): Step[] {
  let state = newGame(seed);
  return actions.map((played) => {
    const taken = step(seed, state, played);
    state = taken.after;
    return taken;
  });
}

/**
 * A legal action picked at random. Ending the turn is rarely picked while
 * something else can be done, so that turns get far.
 */
export function randomLegal(view: GameView, rng: number): Action {
  const roll = nextRandom(rng);
  const busy = view.legal.filter((a) => a.type !== "endTurn");
  const options = busy.length > 0 && roll.value < 0.9 ? busy : view.legal;
  const draw = nextRandom(roll.rng);
  const action = options[Math.floor(draw.value * options.length)];
  if (!action) throw new Error(`Player ${view.you} has no legal action`);
  return action;
}

const ALL_CARDS: CardId[] = CARD_DEFS.flatMap((def) =>
  Array.from({ length: def.quantity }, (_, i) => `${def.id}#${i + 1}`),
).sort();

function ensure(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** Throws when the state breaks a rule that holds at every moment. */
export function checkInvariants(state: GameState): void {
  checkCards(state);
  checkNumbers(state);
  checkWaiting(state);
  for (const { id } of state.players) checkSecrecy(state, id);
}

/** The 110 cards are each in exactly one place. */
function checkCards(state: GameState): void {
  const cards = allCards(state).sort();
  ensure(
    ALL_CARDS.length === 110 &&
      cards.length === ALL_CARDS.length &&
      cards.every((card, i) => card === ALL_CARDS[i]),
    "The zones do not hold each of the 110 cards exactly once",
  );
  ensure(state.tradeRow.length === 5, "The trade row does not have 5 slots");
}

function checkNumbers(state: GameState): void {
  const count = (value: number, name: string) =>
    ensure(
      Number.isInteger(value) && value >= 0,
      `${name} is not a whole number of 0 or more: ${value}`,
    );
  count(state.turn.number, "The turn number");
  count(state.turn.nextShipToTop, "nextShipToTop");
  for (const player of state.players) {
    count(player.trade, "Trade");
    count(player.combat, "Combat");
    count(player.pendingDiscards, "Pending discards");
    for (const { id } of player.inPlay) count(defOf(id).defense, "Defense");
  }
  // The attack that wins the game may take more authority than is left.
  for (const { authority } of state.sides) {
    ensure(Number.isInteger(authority), `Authority: ${authority}`);
    if (!state.result)
      ensure(authority > 0, `A side at ${authority} authority still plays`);
  }
}

/** Who must act can, the others cannot, and nothing else is left undone. */
function checkWaiting(state: GameState): void {
  if (!state.choice) {
    ensure(state.queue.length === 0, "Effects are queued without a choice");
    ensure(state.turn.playAll === null, "Play all stopped without a choice");
  }
  for (const { id } of state.players) {
    const canAct = legalActions(state, id).length > 0;
    const shouldAct = !state.result && id === mustAct(state);
    ensure(
      canAct === shouldAct,
      shouldAct
        ? `Player ${id} must act and has no legal action`
        : `Player ${id} has to wait and has a legal action`,
    );
  }
}

/** A view names no card of another hand, of a deck or of the trade deck. */
function checkSecrecy(state: GameState, viewer: PlayerId): void {
  const seen = JSON.stringify(viewFor(state, viewer));
  const hidden = [
    ...state.players.flatMap((p) =>
      p.id === viewer ? p.deck : [...p.hand, ...p.deck],
    ),
    ...state.tradeDeck,
  ];
  for (const card of hidden)
    ensure(
      !seen.includes(`"${card}"`),
      `The view of player ${viewer} shows ${card}`,
    );
}
