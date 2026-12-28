import { useState, type ComponentProps } from "react";
import type { CardId, Choice } from "../engine";
import type { CardFace } from "./CardFace";
import { mostToPick } from "./describe";

type PickProps = Pick<
  ComponentProps<typeof CardFace>,
  "glow" | "selected" | "dimmed" | "onClick"
>;

export interface Picking {
  /** In the order of the choice, as in `legal`. */
  selected: CardId[];
  /** How a card looks and reacts, or null when no card is to be picked. */
  propsFor(card: CardId): PickProps | null;
}

/** The cards selected for a choice. A new `position` starts from none. */
export function usePicking(choice: Choice | null, position: string): Picking {
  const [picked, setPicked] = useState<{ position: string; cards: CardId[] }>({
    position,
    cards: [],
  });
  if (picked.position !== position) setPicked({ position, cards: [] });

  if (choice?.kind !== "pickCards")
    return { selected: [], propsFor: () => null };
  const { eligible } = choice;
  const cards = picked.position === position ? picked.cards : [];

  /** One card too many takes the place of the one picked first. */
  const toggle = (card: CardId) =>
    setPicked({
      position,
      cards: cards.includes(card)
        ? cards.filter((other) => other !== card)
        : [...cards, card].slice(-mostToPick(choice)),
    });

  return {
    selected: eligible.filter((card) => cards.includes(card)),
    propsFor: (card) =>
      eligible.includes(card)
        ? {
            glow: "pick",
            selected: cards.includes(card),
            onClick: () => toggle(card),
          }
        : { dimmed: true },
  };
}
