import {
  defOf,
  type CardId,
  type Choice,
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
