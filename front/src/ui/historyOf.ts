import {
  defOf,
  type CardId,
  type GameEvent,
  type PlayerId,
  type ScrapOrigin,
} from "../engine";
import type { MatchView } from "../match/match";
import { cardCount } from "./describe";

type Gained = Extract<GameEvent, { type: "gained" }>;

/** What a card gave, all at once or in several times. */
export interface Gain {
  resource: Gained["resource"];
  amount: number;
  authority: { before: number; after: number } | null; // only for authority
}

export type LineEvent =
  | Exclude<GameEvent, { type: "gained" | "turnStarted" }>
  | { type: "gave"; player: PlayerId; card: CardId }; // a card with no other line this turn

export interface HistoryLine {
  event: LineEvent;
  times: number; // the same thing in a row
  gains: Gain[];
}

export interface HistoryTurn {
  turn: number;
  player: PlayerId;
  /** The first turn after your last one. */
  isNews: boolean;
  lines: HistoryLine[];
}

/** The log as it is read: by turn, oldest first, with what each card gave. */
export function historyOf(view: MatchView): HistoryTurn[] {
  const { log, game } = view;
  // The first turn has no "turnStarted"; its first event is its player's.
  const [first] = log;
  const starter =
    first && "player" in first.event ? first.event.player : game.active;
  let current = newTurn(first?.turn ?? game.turnNumber, starter);
  const turns = [current];
  for (const { turn, event } of log) {
    if (event.type === "turnStarted") {
      current = newTurn(turn, event.player);
      turns.push(current);
    } else if (event.type === "gained") addGain(current.lines, event);
    else current.lines.push({ event, times: 1, gains: [] });
  }
  const yourLast = turns
    .slice(0, -1)
    .findLastIndex(({ player }) => player === game.you);
  return turns.map((turn, index) => ({
    ...turn,
    isNews: yourLast >= 0 && index === yourLast + 1,
    lines: merged(turn.lines),
  }));
}

function newTurn(turn: number, player: PlayerId): HistoryTurn {
  return { turn, player, isNews: false, lines: [] };
}

/** Adds to the last line of the card that gave it, or to a new one. */
function addGain(lines: HistoryLine[], event: Gained): void {
  const { player, source, resource, amount } = event;
  let line = lines.findLast((each) => canGive(each.event, source));
  if (!line) {
    const gave: LineEvent = { type: "gave", player, card: source };
    line = { event: gave, times: 1, gains: [] };
    lines.push(line);
  }
  if (event.resource !== "authority") {
    const known = line.gains.find((gain) => gain.resource === resource);
    if (known) known.amount += amount;
    else line.gains.push({ resource, amount, authority: null });
    return;
  }
  // Another card may have given some in between: one total would then be wrong.
  const { before, after } = event;
  const last = line.gains.findLast(({ authority }) => authority !== null);
  if (last?.authority?.after === before) {
    last.amount += amount;
    last.authority.after = after;
  } else line.gains.push({ resource, amount, authority: { before, after } });
}

function canGive(event: LineEvent, card: CardId): boolean {
  switch (event.type) {
    case "played":
    case "copied":
    case "scrapped":
    case "gave":
      return event.card === card;
    default:
      return false;
  }
}

/** Joins the same plays in a row, with their total. */
function merged(lines: HistoryLine[]): HistoryLine[] {
  const result: { line: HistoryLine; each: HistoryLine }[] = [];
  for (const each of lines) {
    const last = result.at(-1);
    if (last && isSamePlay(last.each, each)) {
      const times = last.line.times + 1;
      const gains = each.gains.map((gain) => ({
        ...gain,
        amount: gain.amount * times,
      }));
      last.line = { ...last.line, times, gains };
    } else result.push({ line: each, each });
  }
  return result.map(({ line }) => line);
}

function isSamePlay(one: HistoryLine, other: HistoryLine): boolean {
  return (
    one.event.type === "played" &&
    other.event.type === "played" &&
    defOf(one.event.card).id === defOf(other.event.card).id &&
    one.gains.length === other.gains.length &&
    one.gains.every(({ resource, amount, authority }) => {
      const same = other.gains.find((gain) => gain.resource === resource);
      return authority === null && same?.amount === amount;
    })
  );
}

/** Words, a card by def id, or a change of authority. */
export type Part =
  | string
  | { card: string }
  | { before: number; after: number };

const ORIGINS: Record<ScrapOrigin, string> = {
  hand: "from hand",
  discard: "from the discard pile",
  tradeRow: "from the trade row",
  inPlay: "from play",
};

/** `player` is the one whose turn it is: they are not named. */
export function sentenceOf(
  { event, times }: HistoryLine,
  player: PlayerId,
  names: Record<PlayerId, string>,
): Part[] {
  const nameOf = (id: PlayerId) => names[id] ?? "";
  const does = (who: PlayerId, verb: string) =>
    who === player
      ? `${verb.charAt(0).toUpperCase()}${verb.slice(1)}`
      : `${nameOf(who)} ${verb}`;
  switch (event.type) {
    case "played":
      return [
        does(event.player, "played "),
        named(event.card),
        ...(times > 1 ? [` ×${times}`] : []),
      ];
    case "gave":
      return [named(event.card)];
    case "drew":
      return [does(event.player, `drew ${cardCount(event.count)}`)];
    case "shuffled":
      return [does(event.player, "shuffled the discard pile into a new deck")];
    case "acquired":
      return "paid" in event.terms
        ? [
            does(event.player, "bought "),
            named(event.card),
            ` for ${event.terms.paid} trade`,
          ]
        : [
            does(event.player, "took "),
            named(event.card),
            " for free, with ",
            named(event.terms.freeWith),
          ];
    case "scrapped":
      return [
        does(event.player, "scrapped "),
        named(event.card),
        ` ${ORIGINS[event.from]}`,
        ...(event.source === null ? [] : [", with ", named(event.source)]),
      ];
    case "discarded":
      return [does(event.player, "discarded "), named(event.card)];
    case "baseDestroyed":
      return [
        does(event.by, `destroyed ${nameOf(event.player)}'s `),
        named(event.card),
        ...("combat" in event.using
          ? [` with ${event.using.combat} combat`]
          : [", with ", named(event.using.card)]),
      ];
    case "movedToDeck":
      return [
        does(event.player, "put "),
        named(event.card),
        " on top of the deck",
      ];
    case "copied":
      return [named(event.card), " copied ", { card: event.copyOf }];
    case "attacked":
      return [
        does(
          event.player,
          `attacked ${nameOf(event.target)} for ${event.amount} `,
        ),
        { before: event.before, after: event.after },
      ];
    case "mustDiscard":
      return [
        `${nameOf(event.player)} must discard a card, because of `,
        named(event.source),
      ];
    case "eliminated":
      return [`${nameOf(event.player)} is out`];
    case "won":
      return [`${event.players.map(nameOf).join(" and ")} won the game`];
  }
}

function named(card: CardId): Part {
  return { card: defOf(card).id };
}
