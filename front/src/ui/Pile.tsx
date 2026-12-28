import type { ReactNode } from "react";
import type { CardId } from "../engine";
import { CardFace, type Glow } from "./CardFace";

/** The back of a card. */
export function CardBack({ children }: { children?: ReactNode }) {
  return <span className="card-back">{children}</span>;
}

/** A pile and its count, face up when `top` is given, face down otherwise. */
export function Pile(props: {
  name: string;
  count: number;
  top?: { card: CardId; size: "small" | "medium"; glow?: Glow };
  onClickTop?: () => void;
}) {
  const { name, count, top, onClickTop } = props;
  const cards = count === 1 ? "card" : "cards";
  return (
    <div
      className="pile"
      role="group"
      aria-label={`${name}: ${count} ${cards}`}
    >
      {top && <CardFace {...top} sideways onClick={onClickTop} />}
      {!top && count > 0 && <CardBack />}
      {count === 0 && <span className="pile__empty" />}
      <span className="pile__count">{count}</span>
    </div>
  );
}

/** The backs of the cards another player holds, and their count. */
export function HiddenHand({ name, count }: { name: string; count: number }) {
  const cards = count === 1 ? "card" : "cards";
  return (
    <div
      className="hidden-hand fan"
      role="group"
      aria-label={`${name}'s hand: ${count} ${cards}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="slot">
          <CardBack />
        </div>
      ))}
      <span className="pile__count">{count}</span>
    </div>
  );
}
