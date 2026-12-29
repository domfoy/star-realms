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

/** Explorers are worth buying during a player's first turns: this many. */
const EXPLORER_ROUNDS = 5;
/** Below this authority, an option that gives authority is preferred. */
const LOW_AUTHORITY = 15;

type PickCardsChoice = Extract<Choice, { kind: "pickCards" }>;
type OptionChoice = Extract<Choice, { kind: "option" }>;
type Gain = "gainTrade" | "gainCombat" | "gainAuthority";

/** A scrap ability, of a card in play or still to be played. */
interface Scrap {
  card: CardId;
  effects: Effect[]; // those of the copied card, for Stealth Needle
}

/** A scrap ability that gives combat, and how much. */
type CombatScrap = Scrap & { combat: number };

/** How to defeat a player this turn: the scraps to use, then attacks. */
interface WinPlan {
  target: PlayerView;
  destroy: Scrap[]; // each removes one outpost
  combat: CombatScrap[];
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
      const eligible = byThreat(view)
        .map((opponent) => opponent.id)
        .filter((id) => choice.eligible.includes(id));
      const doomed = planWin(view)?.target.id;
      const target =
        doomed !== undefined && eligible.includes(doomed)
          ? doomed
          : eligible[0];
      return view.legal.find(
        (a) => a.type === "pickPlayer" && a.player === target,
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
    case "destroyBase": {
      // To win, the outpost that would cost the most combat goes.
      const plan = planWin(view, 0, 1);
      const inTheWay = plan
        ? strongestFirst(outpostsOf(plan.target)).filter((card) =>
            eligible.includes(card),
          )
        : [];
      if (inTheWay.length > 0) return inTheWay.slice(0, max);
      // The leader's outposts, then any outpost, then the target's plain bases.
      const enemies = byThreat(view);
      const preferred = [
        enemies.slice(0, 1).flatMap(outpostsOf),
        enemies.flatMap(outpostsOf),
        basesOf(openTargetOf(enemies)),
      ]
        .map((bases) => eligible.filter((card) => bases.includes(card)))
        .find((bases) => bases.length > 0);
      return mostExpensiveFirst(view, preferred ?? eligible).slice(0, max);
    }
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
  const winning = combatGained > 0 && planWin(view, combatGained) !== undefined;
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

/** Takes the next step of the winning plan, once the hand has been played. */
function winNow(view: GameView): Action | undefined {
  const plan = planWin(view);
  if (!plan) return undefined;
  const scrap = plan.destroy[0] ?? plan.combat[0];
  if (scrap) return useScrap(view, scrap.card);
  const outposts = outpostsOf(plan.target);
  if (outposts.length > 0) return attackBase(view, outposts);
  return view.legal.find(
    (a) => a.type === "attackPlayer" && a.target === plan.target.id,
  );
}

/**
 * Whether a player can be defeated this turn, and how: with the scrap
 * abilities that give up the cheapest cards, then the fewest. It counts
 * `extraCombat` from the choice being made, and `freeDestroys` outposts that it
 * can destroy.
 */
function planWin(
  view: GameView,
  extraCombat = 0,
  freeDestroys = 0,
): WinPlan | undefined {
  const total = myself(view).combat + combatToCome(view) + extraCombat;
  const combatAvailable = combatScraps(view);
  const destroyAvailable = destroyScraps(view);
  for (const target of opponentsOf(view)) {
    // A destroyed outpost saves its defense: the strongest go first.
    const defenses = strongestFirst(outpostsOf(target)).map(
      (card) => defOf(card).defense,
    );
    let best: WinPlan | undefined;
    for (let count = 0; count <= destroyAvailable.length; count += 1) {
      const standing = defenses.slice(count + freeDestroys);
      const needed = standing.reduce((sum, d) => sum + d, target.authority);
      const combat = cheapestReaching(combatAvailable, needed - total);
      if (!combat) continue;
      const destroy = destroyAvailable.slice(0, count);
      const scraps = [...destroy, ...combat];
      if (!best || isCheaper(scraps, [...best.destroy, ...best.combat]))
        best = { target, destroy, combat };
      if (standing.length === 0) break;
    }
    if (best) return best;
  }
  return undefined;
}

/**
 * The combat still certain to come this turn: from the cards in hand, which
 * "Play all" will play, and from the abilities they and the bases still offer.
 */
function combatToCome(view: GameView): number {
  const { hand, inPlay } = myself(view);
  const toPlay = (hand ?? []).map((card) => ({ card, def: defOf(card) }));
  const all = [
    ...inPlay.map((c) => ({ card: c.id, def: defInPlay(c) })),
    ...toPlay,
  ];
  const hasAlly = (card: CardId, faction: Faction) =>
    faction !== "Unaligned" &&
    all.some(
      (other) =>
        other.card !== card &&
        (other.def.passive === "allyForAll" || other.def.faction === faction),
    );
  const shipsToPlay = toPlay.filter((c) => c.def.type === "ship").length;
  const perShip = all.filter((c) => c.def.passive === "combatPerShip").length;

  let combat = shipsToPlay * perShip;
  for (const { card, def } of toPlay) {
    combat += bestCombat(def.primary);
    if (hasAlly(card, def.faction)) combat += bestCombat(def.ally);
  }
  for (const card of inPlay) {
    const def = defInPlay(card);
    if (card.abilities.primary === "available")
      combat += bestCombat(def.primary);
    if (card.abilities.ally === "waiting" && hasAlly(card.id, def.faction))
      combat += bestCombat(def.ally);
  }
  return combat;
}

/** The combat these effects give, taking the best option where there is one. */
function bestCombat(effects: Effect[]): number {
  return effects.reduce(
    (sum, effect) =>
      effect.kind === "chooseOne"
        ? sum + Math.max(...effect.options.map(bestCombat))
        : sum + amountOf([effect], "gainCombat"),
    0,
  );
}

/**
 * The scraps giving at least `missing` combat for the lowest total cost, then
 * with the fewest cards.
 */
function cheapestReaching(
  scraps: CombatScrap[],
  missing: number,
): CombatScrap[] | undefined {
  if (missing <= 0) return [];
  // The cheapest set for each amount of combat, amounts capped at `missing`.
  const sets = new Map<number, CombatScrap[]>([[0, []]]);
  for (const scrap of scraps) {
    for (const [amount, set] of [...sets]) {
      const reached = Math.min(missing, amount + scrap.combat);
      const candidate = [...set, scrap];
      const known = sets.get(reached);
      if (!known || isCheaper(candidate, known)) sets.set(reached, candidate);
    }
  }
  return sets.get(missing);
}

function isCheaper(scraps: Scrap[], than: Scrap[]): boolean {
  const difference = priceOf(scraps) - priceOf(than);
  return difference < 0 || (difference === 0 && scraps.length < than.length);
}

/** The total cost of the cards these scraps give up. */
function priceOf(scraps: Scrap[]): number {
  return scraps.reduce((sum, s) => sum + costOf(s.card), 0);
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
  const early = view.turnNumber <= EXPLORER_ROUNDS * view.players.length;
  return view.explorer !== null && early ? [...row, view.explorer] : row;
}

/**
 * Outposts first: one that is affordable, or a scrap ability that deals with
 * one, the leader's before anyone's. Then the other bases, those of the player
 * about to be attacked first.
 */
function attackBases(view: GameView): Action | undefined {
  const enemies = byThreat(view);
  const leader = enemies.slice(0, 1);
  const leaderOutposts = leader.flatMap(outpostsOf);
  const outposts = enemies.flatMap(outpostsOf);
  return (
    attackBase(view, leaderOutposts) ??
    attackBase(view, outposts) ??
    scrapForOutpost(view, leaderOutposts) ??
    scrapForOutpost(view, outposts) ??
    attackBase(view, basesOf(openTargetOf(enemies))) ??
    attackBase(view, basesOf(enemies))
  );
}

/**
 * For outposts that the combat in hand cannot destroy: a scrap ability that
 * destroys one, or those whose combat makes one affordable, whichever gives up
 * the cheaper cards.
 */
function scrapForOutpost(
  view: GameView,
  outposts: CardId[],
): Action | undefined {
  if (outposts.length === 0) return undefined;
  const weakest = Math.min(...outposts.map((card) => defOf(card).defense));
  const forCombat = cheapestReaching(
    combatScraps(view),
    weakest - myself(view).combat,
  );
  const [destroy] = destroyScraps(view);
  const scrap =
    forCombat && (!destroy || priceOf(forCombat) <= costOf(destroy.card))
      ? forCombat[0]
      : destroy;
  return scrap && useScrap(view, scrap.card);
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

/** Sends all the combat at the leader, or the next one that can be attacked. */
function attackPlayer(view: GameView): Action | undefined {
  for (const target of byThreat(view)) {
    const attack = view.legal.find(
      (a) => a.type === "attackPlayer" && a.target === target.id,
    );
    if (attack) return attack;
  }
  return undefined;
}

/**
 * The scrap abilities of the cards in play, and of the cards in hand once they
 * are played. Read from the cards, not from `view.legal`, which holds only
 * answers while a choice is pending. Only used in the main phase, where the
 * statuses are up to date.
 */
function scrapsOf(view: GameView): Scrap[] {
  const { hand, inPlay } = myself(view);
  return [
    ...inPlay
      .filter((c) => c.abilities.scrap === "available")
      .map((c) => ({ card: c.id, effects: defInPlay(c).scrap })),
    ...(hand ?? []).map((card) => ({ card, effects: defOf(card).scrap })),
  ];
}

function useScrap(view: GameView, card: CardId): Action | undefined {
  return view.legal.find(
    (a) => a.type === "useAbility" && a.ability === "scrap" && a.card === card,
  );
}

/** The scrap abilities that give combat. */
function combatScraps(view: GameView): CombatScrap[] {
  return scrapsOf(view)
    .map((s) => ({ ...s, combat: amountOf(s.effects, "gainCombat") }))
    .filter((s) => s.combat > 0);
}

/** The scrap abilities that destroy a base, the cheapest card first. */
function destroyScraps(view: GameView): Scrap[] {
  return scrapsOf(view)
    .filter((s) => s.effects.some((e) => e.kind === "destroyBase"))
    .sort((a, b) => costOf(a.card) - costOf(b.card));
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

function strongestFirst(bases: CardId[]): CardId[] {
  return bases.toSorted((a, b) => defOf(b).defense - defOf(a).defense);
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

/**
 * The same players, the leader first: the most authority, then the next one in
 * turn order. Going for the weakest would knock players out much sooner.
 */
function byThreat(view: GameView): PlayerView[] {
  const seats = view.players.map((p) => p.id);
  const mine = seats.indexOf(view.you);
  const turnsAway = ({ id }: PlayerView) =>
    (seats.indexOf(id) - mine + seats.length) % seats.length;
  return opponentsOf(view).sort(
    (a, b) => b.authority - a.authority || turnsAway(a) - turnsAway(b),
  );
}

/** The first of these that no outpost protects, if any. */
function openTargetOf(enemies: PlayerView[]): PlayerView[] {
  return enemies.filter((p) => outpostsOf(p).length === 0).slice(0, 1);
}

function basesOf(players: PlayerView[]): CardId[] {
  return players.flatMap((p) => p.inPlay.map((c) => c.id));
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
