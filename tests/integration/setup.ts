import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";

import { NOW } from "../fake-api";
import { server } from "./app";

// pages animate for up to half a second before they change
configure({ asyncUtilTimeout: 5000 });

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  // only the date is fake: requests and animations need real timers
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });

  // jsdom has no layout, no canvas and no blob addresses
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Element.prototype.scrollTo = () => undefined;
  URL.createObjectURL = () => "blob:fake";

  // a computer with a mouse: date pickers look different on touch screens
  window.matchMedia = (query) => ({
    matches: query.includes("pointer: fine"), media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.localStorage.clear();
  vi.useRealTimers();
});

afterAll(() => server.close());
