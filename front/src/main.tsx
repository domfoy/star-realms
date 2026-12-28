import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryStorage } from "./match/memoryStorage";
import { createSaveStore, type SaveStore } from "./match/saves";
import { App } from "./ui/App";
import "./index.css";

const now = () => new Date();

/** Reading `localStorage` throws where the browser blocks a site's data. */
function openSaves(): SaveStore {
  try {
    return createSaveStore(window.localStorage, now);
  } catch {
    const untilClosed = createSaveStore(new MemoryStorage(), now);
    return {
      ...untilClosed,
      save(match) {
        untilClosed.save(match);
        return false; // so that the player is told it will not last
      },
    };
  }
}

const element = document.getElementById("root");
if (!element) throw new Error("No #root in index.html");
export const root = createRoot(element);
root.render(
  <StrictMode>
    <App
      saves={openSaves()}
      newSeed={() => Math.floor(Math.random() * 2 ** 32)}
    />
  </StrictMode>,
);
