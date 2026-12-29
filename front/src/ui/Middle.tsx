import type { ReactNode } from "react";
import type { GameView, InPlayCard, PlayerView } from "../engine";
import { Amount } from "./icons";
import { isBase } from "./offers";

/** The cards played this turn, and what there is to spend. */
export function Middle({
  game,
  cardInPlay,
}: {
  game: GameView;
  cardInPlay(card: InPlayCard): ReactNode;
}) {
  const active = game.players.find((p) => p.id === game.active);
  return (
    <div className="board__middle">
      <section className="fan" aria-label="Played cards">
        {game.players
          .flatMap((p) => p.inPlay)
          .filter((card) => !isBase(card))
          .map(cardInPlay)}
      </section>
      {active && <Pools player={active} />}
    </div>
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
