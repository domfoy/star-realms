import type { PlayerView } from "../engine";
import { Pile } from "./Pile";

/** A player's discard pile and deck. `owner`: "Your" or "Bob's". */
export function PlayerPiles({
  player,
  owner,
  onOpen,
}: {
  player: PlayerView;
  owner: string;
  onOpen(): void;
}) {
  const top = player.discard.at(-1);
  return (
    <>
      <Pile
        name={`${owner} discard pile`}
        count={player.discard.length}
        top={top === undefined ? undefined : { card: top, size: "small" }}
        onOpen={onOpen}
      />
      <Pile name={`${owner} deck`} count={player.deckCount} />
    </>
  );
}
