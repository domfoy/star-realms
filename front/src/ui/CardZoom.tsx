import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { CardId } from "../engine";
import { CardFace } from "./CardFace";
import "./CardZoom.css";

const HOVER_DELAY = 300;
const LONG_PRESS = 400;
/** A click that ends a long press comes at once, or never. */
const CLICK_AFTER_PRESS = 100;

interface Zoomed {
  card: CardId;
  element: HTMLElement;
}

/**
 * Enlarges any face-up card under the pointer: whatever has `data-card`. Put
 * `handlers` on an element around the cards, and `zoom` inside it.
 */
export function useCardZoom() {
  const [zoomed, setZoomed] = useState<Zoomed | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const hovered = useRef<HTMLElement | null>(null);
  const touching = useRef(false);
  const longPressed = useRef(false);

  const close = () => {
    clearTimeout(timer.current);
    setZoomed(null);
  };
  const openAfter = (delay: number, element: HTMLElement) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const { card } = element.dataset;
      if (card === undefined || !element.isConnected) return;
      longPressed.current = touching.current;
      setZoomed({ card, element });
    }, delay);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  // The card can leave, or its place take another one, under a still pointer.
  useEffect(() => {
    if (!zoomed) return;
    const { card, element } = zoomed;
    if (!element.isConnected || element.dataset.card !== card) close();
  });

  const handlers = {
    onPointerOver(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const element = cardAt(event.target);
      if (element === hovered.current) return;
      hovered.current = element;
      close();
      if (element) openAfter(HOVER_DELAY, element);
    },
    onPointerOut({ relatedTarget }: PointerEvent) {
      const inside =
        relatedTarget instanceof Node &&
        hovered.current?.contains(relatedTarget);
      if (inside) return;
      hovered.current = null;
      close();
    },
    onPointerDown(event: PointerEvent) {
      close();
      longPressed.current = false;
      touching.current = event.pointerType === "touch";
      const element = cardAt(event.target);
      if (touching.current && element) openAfter(LONG_PRESS, element);
    },
    onPointerUp() {
      if (touching.current) close();
      touching.current = false;
      setTimeout(() => {
        longPressed.current = false;
      }, CLICK_AFTER_PRESS);
    },
    onPointerCancel() {
      close();
      touching.current = false;
      longPressed.current = false;
    },
    /** No menu of the browser over the enlarged card. */
    onContextMenu(event: MouseEvent) {
      if (touching.current) event.preventDefault();
    },
  };

  /** Whether this click only ends a long press. */
  const endsLongPress = () => {
    const ends = longPressed.current;
    longPressed.current = false;
    return ends;
  };

  return {
    handlers,
    endsLongPress,
    zoom: zoomed && <CardZoom {...zoomed} />,
  };
}

function cardAt(target: EventTarget): HTMLElement | null {
  return target instanceof Element
    ? target.closest<HTMLElement>("[data-card]")
    : null;
}

/** The whole card, upright, on the side of the original that has more room. */
function CardZoom({ card, element }: Zoomed) {
  const { left, right } = element.getBoundingClientRect();
  const onRight = left + right < window.innerWidth;
  return (
    <div
      className="card-zoom"
      role="tooltip"
      style={onRight ? { left: right } : { right: window.innerWidth - left }}
    >
      <CardFace card={card} size="large" />
    </div>
  );
}
