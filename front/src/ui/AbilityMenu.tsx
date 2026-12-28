import { cardDef, defOf, type AbilityKind, type InPlayCard } from "../engine";
import { ABILITY_NAMES, effectText } from "./cardText";
import { useDialog } from "./useDialog";

/** Names the abilities of a card in play, to pick one. */
export function AbilityMenu(props: {
  card: InPlayCard;
  abilities: AbilityKind[];
  onPick: (ability: AbilityKind) => void;
  onClose: () => void;
}) {
  const { card, abilities, onPick, onClose } = props;
  const dialog = useDialog({ onClose, focus: "first button" });
  const own = defOf(card.id);
  const def = card.copyOf === null ? own : cardDef(card.copyOf);

  return (
    <>
      <div className="ability-menu__backdrop" onClick={onClose} />
      <div
        {...dialog}
        className="ability-menu"
        aria-label={`${own.name} abilities`}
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
