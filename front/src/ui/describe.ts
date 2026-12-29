import {
  cardDef,
  defOf,
  type CardId,
  type Choice,
  type GameEvent,
  type GameView,
  type PlayerId,
} from "../engine";
import type { MatchView } from "../match/match";

/** The name of each player, by seat. */
export function namesOf(view: MatchView): Record<PlayerId, string> {
  return Object.fromEntries(
    view.game.players.map(({ id }, seat) => [
      id,
      view.setup.seats[seat]?.name ?? "",
    ]),
  );
}

/** One line of the log, such as "Ana played Cutter". */
export function describeEvent(
  event: GameEvent,
  names: Record<PlayerId, string>,
): string {
  const name = (player: PlayerId) => names[player] ?? "";
  switch (event.type) {
    case "turnStarted":
      return `${name(event.player)}'s turn begins`;
    case "shuffled":
      return `${name(event.player)} shuffled the discard pile into a new deck`;
    case "drew":
      return `${name(event.player)} drew ${cardCount(event.count)}`;
    case "played":
    case "acquired":
    case "scrapped":
    case "discarded":
      return `${name(event.player)} ${event.type} ${defOf(event.card).name}`;
    case "baseDestroyed":
      return `${name(event.player)}'s ${defOf(event.card).name} was destroyed`;
    case "gained":
      return `${name(event.player)} gained ${event.amount} ${event.resource} from ${defOf(event.source).name}`;
    case "movedToDeck":
      return `${name(event.player)} put ${defOf(event.card).name} on top of the deck`;
    case "copied":
      return `${name(event.player)}'s ${defOf(event.card).name} copied ${cardDef(event.copyOf).name}`;
    case "attacked":
      return `${name(event.player)} attacked ${name(event.target)} for ${event.amount}`;
    case "mustDiscard":
      return `${name(event.player)} must discard a card`;
    case "eliminated":
      return `${name(event.player)} is out`;
    case "won":
      return `${event.players.map(name).join(" and ")} won the game`;
  }
}

/** What a choice asks the player. */
export function questionOf(choice: Choice, game: GameView): string {
  switch (choice.kind) {
    case "pickCards":
      return pickQuestion(choice, game);
    case "option":
      return "Choose one";
    case "confirmAbility":
      return choice.source === null
        ? "Use this ability?"
        : `Use ${defOf(choice.source).name}?`;
    case "pickPlayer":
      return "Choose who discards a card";
    case "destination":
      return "Put it on top of your deck?";
  }
}

type PickCards = Extract<Choice, { kind: "pickCards" }>;

/** The card's own maximum can be more than the cards there are to pick. */
export function mostToPick({ max, eligible }: PickCards): number {
  return Math.min(max, eligible.length);
}

function pickQuestion(choice: PickCards, game: GameView): string {
  const most = mostToPick(choice);
  const upTo = most > 1 && choice.min < most ? "up to " : "";
  const cards = `${upTo}${cardCount(most)}`;
  switch (choice.purpose) {
    case "scrap":
      return `Scrap ${cards} ${placeOf(choice.eligible, game)}`;
    case "discard":
    case "forcedDiscard":
      return `Discard ${cards}`;
    case "destroyBase":
      return "Destroy target base";
    case "acquireFree":
      return "Take a ship for free";
    case "copyShip":
      return "Copy a ship you played";
  }
}

function placeOf(cards: CardId[], game: GameView): string {
  if (cards.some((card) => game.tradeRow.includes(card)))
    return "in the trade row";
  const you = game.players.find((player) => player.id === game.you);
  const places = [
    cards.some((card) => you?.hand?.includes(card)) && "hand",
    cards.some((card) => you?.discard.includes(card)) && "discard pile",
  ].filter(Boolean);
  return `from your ${places.join(" or ")}`;
}

export function cardCount(count: number): string {
  return count === 1 ? "a card" : `${count} cards`;
}
