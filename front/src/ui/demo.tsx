import { createRoot } from "react-dom/client";
import { Board, type BoardHandlers } from "./Board";
import { demoBoards } from "./demoBoards";

// Development only: /demo.html?board=<name> shows a board and logs its clicks.
const name = new URLSearchParams(window.location.search).get("board");
const view = demoBoards.get(name ?? "start");
const handlers: BoardHandlers = {
  act: (action) => console.log("act", JSON.stringify(action)),
  undo: () => console.log("undo"),
  redo: () => console.log("redo"),
};

const root = document.getElementById("root");
if (!root) throw new Error("No #root in demo.html");
createRoot(root).render(
  view ? (
    <Board
      view={view}
      handlers={handlers}
      busy={false}
      onNewGame={() => console.log("new game")}
    />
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
