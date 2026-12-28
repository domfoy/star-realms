import type { ComponentProps, ReactNode } from "react";
import { CardFace } from "./CardFace";

/** The back of a card. */
export function CardBack({ children }: { children?: ReactNode }) {
  return <span className="card-back">{children}</span>;
}

/**
 * A pile and its count, face up when `top` is given, face down otherwise.
 * `onOpen`: a click anywhere on it asks to see all its cards.
 */
export function Pile(props: {
  name: string;
  count: number;
  top?: ComponentProps<typeof CardFace>;
  onOpen?: () => void;
}) {
  const { name, count, top, onOpen } = props;
  const cards = count === 1 ? "card" : "cards";
  return (
    <div
      className="pile"
      role="group"
      aria-label={`${name}: ${count} ${cards}`}
    >
      {top && <CardFace {...top} sideways />}
      {!top && count > 0 && <CardBack />}
      {count === 0 && <span className="pile__empty" />}
      <span className="pile__count">{count}</span>
      {onOpen && top && (
        <button
          type="button"
          className="pile__open"
          aria-label={`${name}, show all`}
          data-card={top.card}
          onClick={onOpen}
        />
      )}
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
