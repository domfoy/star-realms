import { useEffect, useRef } from "react";
import { cardDef, defOf, type AbilityKind, type InPlayCard } from "../engine";
import { ABILITY_NAMES, effectText } from "./cardText";

/** Names the abilities of a card in play, to pick one. */
export function AbilityMenu(props: {
  card: InPlayCard;
  abilities: AbilityKind[];
  onPick: (ability: AbilityKind) => void;
  onClose: () => void;
}) {
  const { card, abilities, onPick, onClose } = props;
  const menu = useRef<HTMLDivElement>(null);
  const own = defOf(card.id);
  const def = card.copyOf === null ? own : cardDef(card.copyOf);

  // Takes the keyboard while open, then gives it back to the card.
  useEffect(() => {
    const before = document.activeElement;
    menu.current?.querySelector("button")?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  return (
    <>
      <div className="ability-menu__backdrop" onClick={onClose} />
      <div
        ref={menu}
        className="ability-menu"
        role="dialog"
        aria-label={`${own.name} abilities`}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        {abilities.map((ability) => (
          <button key={ability} type="button" onClick={() => onPick(ability)}>
            <strong>{ABILITY_NAMES[ability]}:</strong>{" "}
            {effectText(def[ability])}
          </button>
        ))}
      </div>
    </>
  );
}
