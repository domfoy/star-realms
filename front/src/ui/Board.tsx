import { useState, type MouseEvent } from "react";
import type {
  Action,
  CardId,
  InPlayCard,
  PlayerId,
  PlayerView,
} from "../engine";
import type { MatchView } from "../match/match";
import { isOut, withoutActions } from "../match/shown";
import type { BoardHandlers } from "../match/useMatch";
import { AttackButton } from "./AttackButton";
import { CardFace } from "./CardFace";
import { CardInPlay } from "./CardInPlay";
import { useCardZoom } from "./CardZoom";
import { ChoicePanel } from "./ChoicePanel";
import { namesOf } from "./describe";
import { hasSeveralOpponents, opponentsInOrder } from "./display";
import { REPEATS } from "./heldKeys";
import { History } from "./History";
import { Labels } from "./Labels";
import { MainArea } from "./MainArea";
import { MainButton } from "./MainButton";
import { Market, type Offered } from "./Market";
import { Menu, PileWindow } from "./Menu";
import { Middle } from "./Middle";
import { isBase, offerFor } from "./offers";
import { OpponentList } from "./OpponentList";
import { OpponentTop } from "./OpponentTop";
import { OptionChoice } from "./OptionChoice";
import { PlayerPanel } from "./PlayerPanel";
import { PlayerPiles } from "./PlayerPiles";
import { usePicking } from "./usePicking";
import { useSendOnce } from "./useSendOnce";
import { useUndoKeys } from "./useUndoKeys";
import "./Screen.css";
import "./Board.css";

const BASES_PER_ROW = 2;
const BASE_ROWS = 3;

/**
 * The table, seen by `view.game.you`, whose hand is null when it may not be
 * shown. `busy`: the computer is playing. `display`: the opponent whose cards
 * are on the table, chosen with `onKeep` when there are several.
 */
export function Board(props: {
  view: MatchView;
  handlers: BoardHandlers;
  busy: boolean;
  display: PlayerId;
  onKeep(player: PlayerId): void;
  onNewGame(): void;
}) {
  const { handlers, busy, display, onKeep } = props;
  const view = busy ? withoutActions(props.view) : props.view;
  const { game, canUndo, canRedo } = view;
  const { legal, players, choice } = game;
  const names = namesOf(view);
  const nameOf = (player: PlayerView) => names[player.id] ?? "";
  const you = players.find((p) => p.id === game.you);
  const opponents = opponentsInOrder(game);
  const several = hasSeveralOpponents(game);

  const [preview, setPreview] = useState<PlayerId | null>(null);
  const previewed = opponents.find((p) => p.id === preview && !isOut(p));
  const facing = previewed ?? opponents.find((p) => p.id === display);
  const isPreview = facing !== undefined && facing.id !== display;

  const [open, setOpen] = useState<"menu" | "history" | PlayerId | null>(null);
  const opened = players.find((p) => p.id === open);
  // A card's ability menu closes once the legal actions it was opened for change.
  const [menuOf, setMenuOf] = useState<{ card: CardId; legal: string } | null>(
    null,
  );
  const abilitiesOf =
    menuOf?.legal === JSON.stringify(legal) ? menuOf.card : null;
  const position = JSON.stringify([game, view.log.length]);
  const {
    send,
    sendInSeries,
    sendFromMainButton,
    mayOpen,
    guardSecondClick,
    dropSecondClick,
  } = useSendOnce(position);
  const picking = usePicking(choice, position);
  const { handlers: zoomHandlers, endsLongPress, zoom } = useCardZoom();
  const act = (action: Action) => send(() => handlers.act(action));
  const undo = () => {
    // Otherwise a redo, back to the same legal actions, would open it again.
    setMenuOf(null);
    sendInSeries(handlers.undo);
  };
  const redo = () => sendInSeries(handlers.redo);
  const pressMain = (event: MouseEvent, label: string, action: Action) =>
    sendFromMainButton(event, label, () => handlers.act(action));
  const windowOpen = open !== null || abilitiesOf !== null;

  useUndoKeys({ enabled: !windowOpen, canUndo, canRedo, undo, redo });

  const closeHistory = () => {
    setOpen(null);
    guardSecondClick();
  };

  const onClickCapture = (event: MouseEvent) => {
    if (endsLongPress()) event.stopPropagation();
    else if (open === "history" && !isInHistory(event.target)) {
      event.stopPropagation();
      // Not the second click of the double click that has just opened it.
      if (event.detail <= 1) closeHistory();
    } else dropSecondClick(event);
  };

  /** A card outside play: a click can only do one thing. */
  const offered: Offered = (card) => {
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

  const facingPiles = facing && (
    <div className="board__piles">
      <PlayerPiles
        player={facing}
        owner={`${nameOf(facing)}'s`}
        onOpen={() => setOpen(facing.id)}
      />
    </div>
  );

  return (
    <main
      className={several ? "screen board board--several" : "screen board"}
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
      <button
        type="button"
        className="button board__history"
        onClick={() => setOpen("history")}
      >
        History
      </button>
      <div
        className={isPreview ? "board__top board__top--preview" : "board__top"}
      >
        {several && facing && (
          <div className="board__facing">
            <span className="board__facing-name">{nameOf(facing)}</span>
            {isPreview && <span className="board__preview">Preview</span>}
          </div>
        )}
        {facing && (
          <OpponentTop
            key={facing.id}
            player={facing}
            name={nameOf(facing)}
            cardInPlay={cardInPlay}
          />
        )}
        {several && facingPiles}
      </div>
      {several ? (
        <OpponentList
          {...{ opponents, game, names, display, onKeep }}
          onPreview={setPreview}
        />
      ) : (
        <div className="board__opponent-piles">{facingPiles}</div>
      )}
      <Market game={game} offered={offered} />
      <div className="board__panels">
        {!several && opponents.map(panel)}
        {you && panel(you)}
      </div>

      <section className="board__bases" aria-label="Your bases">
        {baseRows(you?.inPlay.filter(isBase) ?? []).map((row, index) => (
          <div key={index} className="fan">
            {row.map(cardInPlay)}
          </div>
        ))}
      </section>
      <Middle game={game} cardInPlay={cardInPlay} />
      <div className="board__piles">
        {you && (
          <PlayerPiles
            player={you}
            owner="Your"
            onOpen={() => setOpen(you.id)}
          />
        )}
      </div>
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
      <MainArea>
        {several && game.mainButton === "attack" ? (
          <AttackButton
            {...{ game, names, display, position, mayOpen }}
            onPress={pressMain}
          />
        ) : (
          <MainButton game={game} onPress={pressMain} />
        )}
      </MainArea>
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
      {open === "history" && <History view={view} onClose={closeHistory} />}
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

function isInHistory(target: EventTarget): boolean {
  return target instanceof Element && target.closest(".history") !== null;
}

/** Rows of two; beyond three rows, longer ones whose cards overlap. */
function baseRows(bases: InPlayCard[]): InPlayCard[][] {
  const length = Math.max(BASES_PER_ROW, Math.ceil(bases.length / BASE_ROWS));
  return Array.from({ length: Math.ceil(bases.length / length) }, (_, row) =>
    bases.slice(row * length, (row + 1) * length),
  );
}
