import type { ComponentProps } from "react";
import type { CardId, GameView } from "../engine";
import { CardFace } from "./CardFace";
import { Pile } from "./Pile";

/** How a card outside play is lit, and what a click on it does. */
export type Offered = (
  card: CardId,
) => Pick<
  ComponentProps<typeof CardFace>,
  "glow" | "selected" | "dimmed" | "onClick"
>;

/** What can be acquired: Explorers, the trade row and the trade deck. */
export function Market({
  game,
  offered,
}: {
  game: GameView;
  offered: Offered;
}) {
  const explorer = game.explorer;
  return (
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
  );
}
