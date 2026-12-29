import { useEffect, useState, type MouseEvent } from "react";
import {
  defOf,
  type Action,
  type CardId,
  type InPlayCard,
  type MainButton,
  type PlayerId,
  type PlayerView,
} from "../engine";
import type { MatchView } from "../match/match";
import type { BoardHandlers } from "../match/useMatch";
import { CardFace } from "./CardFace";
import { CardInPlay } from "./CardInPlay";
import { useCardZoom } from "./CardZoom";
import { ChoicePanel } from "./ChoicePanel";
import { namesOf } from "./describe";
import { REPEATS } from "./heldKeys";
import { Amount } from "./icons";
import { Labels } from "./Labels";
import { Menu, PileWindow } from "./Menu";
import { offerFor } from "./offers";
import { OptionChoice } from "./OptionChoice";
import { HiddenHand, Pile } from "./Pile";
import { PlayerPanel } from "./PlayerPanel";
import { usePicking } from "./usePicking";
import { useSendOnce } from "./useSendOnce";
import "./Screen.css";
import "./Board.css";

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

/**
 * The table, seen by `view.game.you`, whose hand is null when it may not be
 * shown. `busy`: the computer is playing.
 */
export function Board(props: {
  view: MatchView;
  handlers: BoardHandlers;
  busy: boolean;
  onNewGame(): void;
}) {
  const { handlers, busy } = props;
  const view = busy ? watching(props.view) : props.view;
  const { game, canUndo, canRedo } = view;
  const { legal, players, choice } = game;
  const names = namesOf(view);
  const nameOf = (player: PlayerView) => names[player.id] ?? "";
  const you = players.find((p) => p.id === game.you);
  const opponents = players.filter((p) => p.id !== game.you);
  const active = players.find((p) => p.id === game.active);

  const [open, setOpen] = useState<"menu" | PlayerId | null>(null);
  const opened = players.find((p) => p.id === open);
  // A card's ability menu closes once the legal actions it was opened for change.
  const [menuOf, setMenuOf] = useState<{ card: CardId; legal: string } | null>(
    null,
  );
  const abilitiesOf =
    menuOf?.legal === JSON.stringify(legal) ? menuOf.card : null;
  const position = JSON.stringify([game, view.log.length]);
  const { send, sendInSeries, sendFromMainButton, dropSecondClick } =
    useSendOnce(position);
  const picking = usePicking(choice, position);
  const { handlers: zoomHandlers, endsLongPress, zoom } = useCardZoom();
  const act = (action: Action) => send(() => handlers.act(action));
  const undo = () => {
    // Otherwise a redo, back to the same legal actions, would open it again.
    setMenuOf(null);
    sendInSeries(handlers.undo);
  };
  const redo = () => sendInSeries(handlers.redo);
  const windowOpen = open !== null || abilitiesOf !== null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key.toLowerCase() !== "z" || windowOpen) return;
      if (isTextField(event.target)) return;
      event.preventDefault();
      if (event.shiftKey ? canRedo : canUndo) (event.shiftKey ? redo : undo)();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const onClickCapture = (event: MouseEvent) => {
    if (endsLongPress()) event.stopPropagation();
    else dropSecondClick(event);
  };

  /** A card outside play: a click can only do one thing. */
  const offered = (card: CardId) => {
    const { click, glow } = offerFor(game, card);
    return (
      picking.propsFor(card) ?? {
        glow,
        onClick: click ? () => act(click) : undefined,
      }
    );
  };

  const cardInPlay = (card: InPlayCard) => (
    <CardInPlay
      key={card.id}
      {...{ card, game, picking, act }}
      menuOpen={abilitiesOf === card.id}
      onMenu={(isOpen) =>
        setMenuOf(
          isOpen ? { card: card.id, legal: JSON.stringify(legal) } : null,
        )
      }
    />
  );

  const piles = (player: PlayerView, owner: string) => {
    const top = player.discard.at(-1);
    return (
      <>
        <Pile
          name={`${owner} discard pile`}
          count={player.discard.length}
          top={top === undefined ? undefined : { card: top, size: "small" }}
          onOpen={() => setOpen(player.id)}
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
    <main
      className="screen board"
      {...zoomHandlers}
      onClickCapture={onClickCapture}
    >
      <button
        type="button"
        className="button board__menu"
        onClick={() => setOpen("menu")}
      >
        Menu
      </button>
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
              : { card: explorer, size: "medium", ...offered(explorer) }
          }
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
        {you?.hand === null && !game.result && (
          <p className="board__playing">{names[game.waitingFor]} is playing</p>
        )}
      </section>
      <div className="board__main">
        {mainButton && mainAction && (
          <button
            type="button"
            className={`main-button main-button--${game.mainButton}`}
            onClick={(event) =>
              sendFromMainButton(event, mainButton.label, () =>
                handlers.act(mainAction),
              )
            }
          >
            {mainButton.label}
          </button>
        )}
      </div>
      <div className="board__undo" {...REPEATS}>
        <button
          type="button"
          className="button"
          disabled={!canUndo}
          onClick={undo}
        >
          Undo
        </button>
        <button
          type="button"
          className="button"
          disabled={!canRedo}
          onClick={redo}
        >
          Redo
        </button>
      </div>

      {choice?.kind === "option" && (
        <OptionChoice key={position} {...{ choice, game, act }} />
      )}
      {choice && choice.kind !== "option" && (
        <ChoicePanel
          key={position}
          {...{ choice, game, names, picking, act }}
          covered={windowOpen || zoom !== null}
        />
      )}
      <Labels view={view} />
      {open === "menu" && (
        <Menu
          view={view}
          onClose={() => setOpen(null)}
          onEndTurn={() => {
            setOpen(null);
            act({ type: "endTurn" });
          }}
          onNewGame={() => {
            setOpen(null);
            send(props.onNewGame);
          }}
        />
      )}
      {opened && (
        <PileWindow
          title={`${opened === you ? "Your" : `${nameOf(opened)}'s`} discard pile`}
          cards={opened.discard}
          onClose={() => setOpen(null)}
        />
      )}
      {zoom}
      <p className="board__turn-phone">Turn your phone</p>
    </main>
  );
}

/** Where Ctrl+Z belongs to the text being typed. */
function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("input, textarea, select, [contenteditable]") !== null
  );
}

/** The same view for someone who can only look. */
function watching(view: MatchView): MatchView {
  return {
    ...view,
    game: { ...view.game, legal: [], mainButton: null, choice: null },
    canUndo: false,
    canRedo: false,
  };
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
