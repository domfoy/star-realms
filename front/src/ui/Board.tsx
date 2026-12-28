import {
  defOf,
  type Action,
  type CardId,
  type InPlayCard,
  type MainButton,
  type PlayerView,
} from "../engine";
import type { MatchView } from "../match/match";
import { CardFace } from "./CardFace";
import { CardInPlay } from "./CardInPlay";
import { Amount } from "./icons";
import { offerFor } from "./offers";
import { HiddenHand, Pile } from "./Pile";
import { PlayerPanel } from "./PlayerPanel";
import "./Board.css";

export interface BoardHandlers {
  act(action: Action): void;
  undo(): void;
  redo(): void;
}

const MAIN_BUTTONS: Record<
  MainButton,
  { label: string; action: Action["type"] }
> = {
  playAll: { label: "Play all", action: "playAll" },
  attack: { label: "Attack", action: "attackPlayer" },
  endTurn: { label: "End turn", action: "endTurn" },
};

const BASES_PER_ROW = 2;
const BASE_ROWS = 3;

const isBase = (card: InPlayCard) => defOf(card.id).type === "base";

/** The table, seen by `view.game.you`. `busy`: the computer is playing. */
export function Board(props: {
  view: MatchView;
  handlers: BoardHandlers;
  busy: boolean;
}) {
  const { view, handlers, busy } = props;
  const game = busy ? { ...view.game, legal: [], mainButton: null } : view.game;
  const { legal, players } = game;
  const nameOf = (player: PlayerView) =>
    view.setup.seats[players.indexOf(player)]?.name ?? "";
  const you = players.find((p) => p.id === game.you);
  const opponents = players.filter((p) => p.id !== game.you);
  const active = players.find((p) => p.id === game.active);

  /** A card outside play: a click can only do one thing. */
  const offered = (card: CardId) => {
    const { click, glow } = offerFor(game, card);
    return { glow, onClick: click ? () => handlers.act(click) : undefined };
  };

  const cardInPlay = (card: InPlayCard) => (
    <CardInPlay key={card.id} card={card} game={game} act={handlers.act} />
  );

  const piles = (player: PlayerView, owner: string) => {
    const top = player.discard.at(-1);
    return (
      <>
        <Pile
          name={`${owner} discard pile`}
          count={player.discard.length}
          top={top === undefined ? undefined : { card: top, size: "small" }}
        />
        <Pile name={`${owner} deck`} count={player.deckCount} />
      </>
    );
  };

  const panel = (player: PlayerView) => (
    <PlayerPanel
      key={player.id}
      name={nameOf(player)}
      player={player}
      active={player.id === game.active}
      attackable={legal.some(
        (a) => a.type === "attackPlayer" && a.target === player.id,
      )}
    />
  );

  const mainButton = game.mainButton && MAIN_BUTTONS[game.mainButton];
  const mainAction =
    mainButton && legal.find((a) => a.type === mainButton.action);
  const explorer = game.explorer;

  return (
    <main className="board">
      <div className="board__top">
        {opponents.map((opponent) => (
          <div key={opponent.id} className="board__opponent">
            <HiddenHand name={nameOf(opponent)} count={opponent.handCount} />
            <section className="fan" aria-label={`${nameOf(opponent)}'s bases`}>
              {opponent.inPlay.filter(isBase).map(cardInPlay)}
            </section>
          </div>
        ))}
      </div>
      <div className="board__opponent-piles">
        {opponents.map((opponent) => (
          <div key={opponent.id} className="board__piles">
            {piles(opponent, `${nameOf(opponent)}'s`)}
          </div>
        ))}
      </div>

      <div className="board__market">
        <Pile
          name="Explorer pile"
          count={game.explorerCount}
          top={
            explorer === null
              ? undefined
              : { card: explorer, size: "medium", glow: offered(explorer).glow }
          }
          onClickTop={explorer === null ? undefined : offered(explorer).onClick}
        />
        <section className="board__row" aria-label="Trade row">
          {game.tradeRow.map((card, slot) =>
            card === null ? (
              <span key={slot} className="board__empty-slot">
                Empty
              </span>
            ) : (
              <CardFace
                key={slot}
                card={card}
                size="medium"
                sideways
                {...offered(card)}
              />
            ),
          )}
        </section>
        <Pile name="Trade deck" count={game.tradeDeckCount} />
      </div>
      <div className="board__panels">
        {opponents.map(panel)}
        {you && panel(you)}
      </div>

      <section className="board__bases" aria-label="Your bases">
        {baseRows(you?.inPlay.filter(isBase) ?? []).map((row, index) => (
          <div key={index} className="fan">
            {row.map(cardInPlay)}
          </div>
        ))}
      </section>
      <div className="board__middle">
        <section className="fan" aria-label="Played cards">
          {players
            .flatMap((p) => p.inPlay)
            .filter((card) => !isBase(card))
            .map(cardInPlay)}
        </section>
        {active && <Pools player={active} />}
      </div>
      <div className="board__piles">{you && piles(you, "Your")}</div>

      <section className="board__hand fan" aria-label="Your hand">
        {you?.hand?.map((card) => (
          <div key={card} className="slot">
            <CardFace card={card} size="medium" sideways {...offered(card)} />
          </div>
        ))}
      </section>
      <div className="board__main">
        {mainButton && mainAction && (
          <button
            type="button"
            className={`main-button main-button--${game.mainButton}`}
            onClick={() => handlers.act(mainAction)}
          >
            {mainButton.label}
          </button>
        )}
      </div>
    </main>
  );
}

function Pools({ player }: { player: PlayerView }) {
  const { trade, combat } = player;
  return (
    <div className="pools">
      <Amount kind="trade" value={trade} label={`${trade} trade to spend`} />
      <Amount
        kind="combat"
        value={combat}
        label={`${combat} combat to spend`}
      />
    </div>
  );
}

/** Rows of two; beyond three rows, longer ones whose cards overlap. */
function baseRows(bases: InPlayCard[]): InPlayCard[][] {
  const length = Math.max(BASES_PER_ROW, Math.ceil(bases.length / BASE_ROWS));
  return Array.from({ length: Math.ceil(bases.length / length) }, (_, row) =>
    bases.slice(row * length, (row + 1) * length),
  );
}
