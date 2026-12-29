import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createSaveStore } from "../match/saves";
import type { MatchView } from "../match/match";
import type { BoardHandlers } from "../match/useMatch";
import { App } from "./App";
import { Board } from "./Board";
import { demoBoards } from "./demoBoards";
import { useDisplay } from "./display";

// Development only: /demo.html?board=<name> shows a board and logs its clicks,
// /demo.html?app=1 the real game.
const query = new URLSearchParams(window.location.search);
const name = query.get("board");
const view = demoBoards.get(name ?? "start");
const handlers: BoardHandlers = {
  act: (action) => console.log("act", JSON.stringify(action)),
  undo: () => console.log("undo"),
  redo: () => console.log("redo"),
};

const app = (
  <StrictMode>
    <App
      saves={createSaveStore(localStorage, () => new Date())}
      newSeed={() => Math.floor(Math.random() * 2 ** 32)}
    />
  </StrictMode>
);

function DemoBoard({ view }: { view: MatchView }) {
  const display = useDisplay(view.game);
  return (
    <Board
      {...{ view, handlers }}
      {...display}
      busy={false}
      onNewGame={() => console.log("new game")}
    />
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("No #root in demo.html");
createRoot(root).render(
  query.has("app") ? (
    app
  ) : view ? (
    <DemoBoard view={view} />
  ) : (
    <ul>
      {[...demoBoards.keys()].map((board) => (
        <li key={board}>
          <a href={`?board=${board}`}>{board}</a>
        </li>
      ))}
    </ul>
  ),
);
