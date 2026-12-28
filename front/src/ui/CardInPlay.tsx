import { useState } from "react";
import {
  cardDef,
  type Action,
  type GameView,
  type InPlayCard,
} from "../engine";
import { AbilityMenu } from "./AbilityMenu";
import { CardFace } from "./CardFace";
import { offerFor } from "./offers";
import type { Picking } from "./usePicking";

/** A card on the table, with the menu that names its abilities if needed. */
export function CardInPlay(props: {
  card: InPlayCard;
  game: GameView;
  picking: Picking;
  act: (action: Action) => void;
}) {
  const { card, game, picking, act } = props;
  // The legal actions the menu was opened for: it closes once they change.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const { click, menu, glow } = offerFor(game, card.id);
  const isOpen = openFor !== null && openFor === JSON.stringify(game.legal);
  const open = () => setOpenFor(JSON.stringify(game.legal));
  const close = () => setOpenFor(null);
  const send = click && (() => act(click));
  return (
    <div className="slot">
      <CardFace
        card={card.id}
        size="small"
        glow={glow}
        onClick={send ?? (menu.length > 0 ? open : undefined)}
        {...picking.propsFor(card.id)}
      />
      {card.copyOf !== null && (
        <span className="slot__copy">Copies {cardDef(card.copyOf).name}</span>
      )}
      {menu.length > 0 && isOpen && (
        <AbilityMenu
          card={card}
          abilities={menu}
          onClose={close}
          onPick={(ability) => {
            close();
            act({ type: "useAbility", card: card.id, ability });
          }}
        />
      )}
    </div>
  );
}
