import type { ReactNode } from "react";
import type { InPlayCard, PlayerView } from "../engine";
import { isBase } from "./offers";
import { HiddenHand } from "./Pile";

/** What faces you of one opponent: their hidden hand and their bases. */
export function OpponentTop({
  player,
  name,
  cardInPlay,
}: {
  player: PlayerView;
  name: string;
  cardInPlay(card: InPlayCard): ReactNode;
}) {
  return (
    <div className="board__opponent">
      <HiddenHand name={name} count={player.handCount} />
      <section className="fan" aria-label={`${name}'s bases`}>
        {player.inPlay.filter(isBase).map(cardInPlay)}
      </section>
    </div>
  );
}
