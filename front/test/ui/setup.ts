import { afterEach } from "vitest";

// This file also runs for the rules tests, which have no page to clean.
if (typeof document !== "undefined") {
  const { cleanup } = await import("@testing-library/react");
  afterEach(cleanup);
}
