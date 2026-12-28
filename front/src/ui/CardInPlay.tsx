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

/** A card on the table, with the menu that names its abilities if needed. */
export function CardInPlay(props: {
  card: InPlayCard;
  game: GameView;
  act: (action: Action) => void;
}) {
  const { card, game, act } = props;
  // The legal actions the menu was opened for: it closes once they change.
  const [openFor, setOpenFor] = useState<Action[] | null>(null);
  const { click, menu, glow } = offerFor(game, card.id);
  const open = () => setOpenFor(game.legal);
  const close = () => setOpenFor(null);
  const send = click && (() => act(click));
  return (
    <div className="slot">
      <CardFace
        card={card.id}
        size="small"
        glow={glow}
        onClick={send ?? (menu.length > 0 ? open : undefined)}
      />
      {card.copyOf !== null && (
        <span className="slot__copy">Copies {cardDef(card.copyOf).name}</span>
      )}
      {menu.length > 0 && openFor === game.legal && (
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
