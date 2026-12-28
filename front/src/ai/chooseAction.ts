import { cardDef, defOf } from "../engine";
import type {
  Action,
  CardId,
  Choice,
  Effect,
  Faction,
  GameView,
  InPlayCard,
  PlayerView,
} from "../engine";

/** Explorers are worth buying in the first 5 rounds: turns 1 to 10. */
const LAST_EXPLORER_TURN = 10;
/** Below this authority, an option that gives authority is preferred. */
const LOW_AUTHORITY = 15;

type PickCardsChoice = Extract<Choice, { kind: "pickCards" }>;
type OptionChoice = Extract<Choice, { kind: "option" }>;
type Gain = "gainTrade" | "gainCombat" | "gainAuthority";

/** A scrap ability that can be used now, and the combat it gives. */
interface CombatScrap {
  action: Action;
  combat: number;
}

/**
 * The computer opponent: one of `view.legal`, decided from the view alone. The
 * same view always gives the same action, and every action uses something up.
 */
export function chooseAction(view: GameView): Action {
  const [first] = view.legal;
  if (!first) throw new Error(`Player ${view.you} has no legal action`);
  return (
    (view.choice
      ? answerChoice(view, view.choice)
      : legalOfType(view, "playAll") ??
        winNow(view) ??
        buy(view) ??
        attackBases(view) ??
        attackPlayer(view) ??
        legalOfType(view, "endTurn")) ?? first
  );
}

function answerChoice(view: GameView, choice: Choice): Action | undefined {
  switch (choice.kind) {
    case "pickCards":
      return pickCards(view, choice);
    case "option":
      return pickOption(view, choice);
    case "confirmAbility":
      return legalOfType(view, "confirm");
    case "pickPlayer": {
      const [weakest] = opponentsOf(view).filter((opponent) =>
        choice.eligible.includes(opponent.id),
      );
      return view.legal.find(
        (a) => a.type === "pickPlayer" && a.player === weakest?.id,
      );
    }
    case "destination":
      return view.legal.find(
        (a) => a.type === "pickDestination" && a.to === "deck",
      );
  }
}

/** The entry of `legal` that picks exactly the cards wanted, in its own order. */
function pickCards(
  view: GameView,
  choice: PickCardsChoice,
): Action | undefined {
  const wanted = cardsToPick(view, choice);
  return view.legal.find(
    (a) =>
      a.type === "pickCards" &&
      a.cards.length === wanted.length &&
      wanted.every((card) => a.cards.includes(card)),
  );
}

function cardsToPick(
  view: GameView,
  { purpose, eligible, min, max }: PickCardsChoice,
): CardId[] {
  switch (purpose) {
    case "scrap": {
      const junk = eligible.filter((card) => junkRank(card) < 2).length;
      const sorted = eligible.toSorted(
        (a, b) => junkRank(a) - junkRank(b) || costOf(a) - costOf(b),
      );
      return sorted.slice(0, Math.max(min, Math.min(max, junk)));
    }
    case "discard":
    case "forcedDiscard": {
      const sorted = eligible.toSorted(
        (a, b) => costOf(a) - costOf(b) || junkRank(a) - junkRank(b),
      );
      // An optional discard draws as many cards: the cheapest one is cycled.
      return sorted.slice(0, Math.max(min, Math.min(max, 1)));
    }
    case "destroyBase":
    case "acquireFree":
    case "copyShip":
      return mostExpensiveFirst(view, eligible).slice(0, max);
  }
}

/** Vipers go first, then Scouts; anything else is worth keeping. */
function junkRank(card: CardId): number {
  const { id } = defOf(card);
  if (id === "viper") return 0;
  return id === "scout" ? 1 : 2;
}

/**
 * Combat when it wins this turn, authority when low on it, trade while there is
 * something left to buy with it, and combat otherwise.
 */
function pickOption(
  view: GameView,
  { options }: OptionChoice,
): Action | undefined {
  const me = myself(view);
  const offering = (gain: Gain): number | undefined => {
    const index = options.findIndex((effects) => amountOf(effects, gain) > 0);
    return index < 0 ? undefined : index;
  };
  const combat = offering("gainCombat");
  const combatGained = Math.max(
    ...options.map((effects) => amountOf(effects, "gainCombat")),
  );
  const winning = combatGained > 0 && canWin(view, combatGained);
  const outOfReach = cardsForSale(view).some((c) => costOf(c) > me.trade);
  const index =
    (winning ? combat : undefined) ??
    (me.authority < LOW_AUTHORITY ? offering("gainAuthority") : undefined) ??
    (outOfReach ? offering("gainTrade") : undefined) ??
    combat ??
    offering("gainAuthority") ??
    0;
  return view.legal.find((a) => a.type === "pickOption" && a.index === index);
}

function amountOf(effects: Effect[], gain: Gain): number {
  return effects.reduce(
    (sum, e) => (e.kind === gain ? sum + e.amount : sum),
    0,
  );
}

/** Finishes a player now, using scrap abilities and clearing outposts for it. */
function winNow(view: GameView): Action | undefined {
  const me = myself(view);
  const scraps = combatScraps(view);
  for (const target of opponentsOf(view)) {
    if (!canFinish(view, target, 0)) continue;
    const outposts = outpostsOf(target);
    if (me.combat < combatToFinish(target)) return scraps[0]?.action;
    if (outposts.length > 0) return attackBase(view, outposts);
    return view.legal.find(
      (a) => a.type === "attackPlayer" && a.target === target.id,
    );
  }
  return undefined;
}

function canWin(view: GameView, extraCombat: number): boolean {
  return opponentsOf(view).some((target) =>
    canFinish(view, target, extraCombat),
  );
}

/** Whether all the combat there is to get this turn defeats the target. */
function canFinish(
  view: GameView,
  target: PlayerView,
  extraCombat: number,
): boolean {
  const scrapped = combatScraps(view).reduce((sum, s) => sum + s.combat, 0);
  const total = myself(view).combat + scrapped + extraCombat;
  return total >= combatToFinish(target);
}

/** The target's authority, after the outposts in the way. */
function combatToFinish(target: PlayerView): number {
  return outpostsOf(target).reduce(
    (sum, card) => sum + defOf(card).defense,
    target.authority,
  );
}

/** The most expensive card affordable; then the faction owned most of. */
function buy(view: GameView): Action | undefined {
  const forSale = cardsForSale(view);
  const affordable = view.legal.flatMap((a) =>
    a.type === "acquire" && forSale.includes(a.card) ? [a.card] : [],
  );
  const [best] = mostExpensiveFirst(view, affordable);
  return view.legal.find((a) => a.type === "acquire" && a.card === best);
}

/** The cards on offer that are worth buying at this point of the game. */
function cardsForSale(view: GameView): CardId[] {
  const row = view.tradeRow.filter((card) => card !== null);
  return view.explorer !== null && view.turnNumber <= LAST_EXPLORER_TURN
    ? [...row, view.explorer]
    : row;
}

/**
 * Outposts first: one that is affordable, or a scrap towards one that becomes
 * affordable with it. Then the other bases.
 */
function attackBases(view: GameView): Action | undefined {
  const enemies = opponentsOf(view);
  const outposts = enemies.flatMap(outpostsOf);
  const attack = attackBase(view, outposts);
  if (attack) return attack;
  const scraps = combatScraps(view);
  const reachable = scraps.reduce(
    (sum, s) => sum + s.combat,
    myself(view).combat,
  );
  if (outposts.some((card) => defOf(card).defense <= reachable))
    return scraps[0]?.action;
  return attackBase(
    view,
    enemies.flatMap((enemy) => enemy.inPlay.map((c) => c.id)),
  );
}

/** Attacks the most expensive of these bases that can be attacked. */
function attackBase(view: GameView, bases: CardId[]): Action | undefined {
  const [best] = mostExpensiveFirst(
    view,
    view.legal.flatMap((a) =>
      a.type === "attackBase" && bases.includes(a.card) ? [a.card] : [],
    ),
  );
  return view.legal.find((a) => a.type === "attackBase" && a.card === best);
}

/** Sends all the combat at the weakest player that can be attacked. */
function attackPlayer(view: GameView): Action | undefined {
  for (const target of opponentsOf(view)) {
    const attack = view.legal.find(
      (a) => a.type === "attackPlayer" && a.target === target.id,
    );
    if (attack) return attack;
  }
  return undefined;
}

/** The scrap abilities that give combat, the biggest first. */
function combatScraps(view: GameView): CombatScrap[] {
  const { inPlay } = myself(view);
  return view.legal
    .flatMap((action): CombatScrap[] => {
      if (action.type !== "useAbility" || action.ability !== "scrap") return [];
      const card = inPlay.find((c) => c.id === action.card);
      const combat = card ? amountOf(defInPlay(card).scrap, "gainCombat") : 0;
      return combat > 0 ? [{ action, combat }] : [];
    })
    .sort((a, b) => b.combat - a.combat);
}

/** A card in play has the abilities of the card it copies. */
function defInPlay(card: InPlayCard) {
  return card.copyOf === null ? defOf(card.id) : cardDef(card.copyOf);
}

/** Ties go to the faction with the most cards among those that can be seen. */
function mostExpensiveFirst(view: GameView, cards: CardId[]): CardId[] {
  const { hand, discard, inPlay } = myself(view);
  const owned = [...(hand ?? []), ...discard, ...inPlay.map((c) => c.id)].map(
    (card) => defOf(card).faction,
  );
  const count = (faction: Faction) =>
    faction === "Unaligned" ? 0 : owned.filter((f) => f === faction).length;
  return cards.toSorted(
    (a, b) =>
      costOf(b) - costOf(a) ||
      count(defOf(b).faction) - count(defOf(a).faction),
  );
}

function costOf(card: CardId): number {
  return defOf(card).cost;
}

function myself(view: GameView): PlayerView {
  const me = view.players.find((p) => p.id === view.you);
  if (!me) throw new Error(`Unknown player: ${view.you}`);
  return me;
}

/** The players still in the game on other sides, the weakest first. */
function opponentsOf(view: GameView): PlayerView[] {
  const { side } = myself(view);
  return view.players
    .filter((p) => p.side !== side && p.authority > 0)
    .sort((a, b) => a.authority - b.authority);
}

function outpostsOf(player: PlayerView): CardId[] {
  return player.inPlay.map((c) => c.id).filter((card) => defOf(card).outpost);
}

function legalOfType(
  view: GameView,
  type: "playAll" | "confirm" | "endTurn",
): Action | undefined {
  return view.legal.find((a) => a.type === type);
}
