import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import reducer, {
  changeDate, goNext, goPrev, scrollX, togglePanoramicView, updateColums, updateHeights, type State,
} from "../../src/redux/tableSlice";

let initial: State;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-10T00:30:00+01:00") });
  initial = reducer(undefined, { type: "start" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("calendar", () => {
  it("starts with thirty days from today", () => {
    expect(initial).toEqual({
      leftmostDate: "2027-03-10",
      columns: 30,
      offsetHeight: 0,
      clientHeight: 0,
      lastFetchPeriod: { from: "2027-03-10", to: "2027-04-08" },
      scrollLeft: 0,
      isPanoramicView: false,
    });
  });

  it.each([
    ["a chosen date", changeDate({ date: "2027-12-20" }), "2027-12-20", "2028-01-18"],
    ["the next period", goNext(), "2027-04-09", "2027-05-08"],
    ["the previous period", goPrev(), "2027-02-08", "2027-03-09"],
  ])("goes to %s and asks for its bookings", (_, action, from, to) => {
    const state = reducer(initial, action);
    expect(state.leftmostDate).toBe(from);
    expect(state.lastFetchPeriod).toEqual({ from, to });
  });

  it("changes the number of days", () => {
    const state = reducer(initial, updateColums({ columns: 15 }));
    expect(state).toEqual({ ...initial, columns: 15, lastFetchPeriod: { from: "2027-03-10", to: "2027-03-24" } });
    expect(reducer(state, goNext()).leftmostDate).toBe("2027-03-25");
  });

  it("remembers how far it is scrolled, never before the start", () => {
    expect(reducer(initial, scrollX(120)).scrollLeft).toBe(120);
    expect(reducer(initial, scrollX(0)).scrollLeft).toBe(0);
    expect(reducer(initial, scrollX(-5)).scrollLeft).toBe(0);
  });

  it("switches to the panoramic view and back", () => {
    const panoramic = reducer(initial, togglePanoramicView());
    expect(panoramic.isPanoramicView).toBe(true);
    expect(reducer(panoramic, togglePanoramicView()).isPanoramicView).toBe(false);
  });

  it("remembers its height", () => {
    expect(reducer(initial, updateHeights({ offsetHeight: 10, clientHeight: 8 }))).toEqual({ ...initial, offsetHeight: 10, clientHeight: 8 });
  });
});
