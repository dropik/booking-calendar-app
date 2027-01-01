import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import bookingsForm, { setBookingsFormFrom, setBookingsFormName, setBookingsFormTo } from "../../src/redux/bookingsFormSlice";
import dialog, { closeAll, goBack, show as showDialog, showBookingDialog, showClientDialog } from "../../src/redux/dialogSlice";
import drawer, { toggle } from "../../src/redux/drawerSlice";
import floors from "../../src/redux/floorsSlice";
import edits, { addUnsaved, removeUnsaved } from "../../src/redux/editsSlice";
import layout, { addAdjustRequest, setSurfaceDim } from "../../src/redux/layoutSlice";
import roomRates from "../../src/redux/roomRatesSlice";
import rooms from "../../src/redux/roomsSlice";
import roomTypes from "../../src/redux/roomTypesSlice";
import scroll, { set } from "../../src/redux/scrollSlice";
import snackbar, { hide, show } from "../../src/redux/snackbarMessageSlice";
import user, { parseColor, previewColor } from "../../src/redux/userSlice";
import { createData } from "../fake-api/data";
import { apiAction } from "./actions";

const start = { type: "start" };
const { user: { password: _, ...account }, ...structure } = createData();
const currentUser = { ...structure, ...account };
const loaded = apiAction("getCurrentUser", "fulfilled", currentUser);

describe("auth", () => {
  const tokens = { accessToken: "access", refreshToken: "refresh" };
  const stored = () => ({
    accessToken: window.localStorage.getItem("accessToken"), refreshToken: window.localStorage.getItem("refreshToken"),
  });

  beforeEach(() => vi.resetModules());
  afterEach(() => window.localStorage.clear());

  it("starts logged out", async () => {
    const { default: auth } = await import("../../src/redux/authSlice");
    expect(auth(undefined, start)).toEqual({ accessToken: "", refreshToken: "" });
  });

  it("starts with the tokens of the last visit", async () => {
    window.localStorage.setItem("accessToken", "old access");
    window.localStorage.setItem("refreshToken", "old refresh");
    const { default: auth } = await import("../../src/redux/authSlice");
    expect(auth(undefined, start)).toEqual({ accessToken: "old access", refreshToken: "old refresh" });
  });

  it("keeps new tokens for the next visit, and forgets them on logout", async () => {
    const { default: auth, setTokens, logout } = await import("../../src/redux/authSlice");

    for (const action of [setTokens(tokens), apiAction("postAuthToken", "fulfilled", tokens)]) {
      const loggedIn = auth(undefined, action);
      expect(loggedIn).toEqual(tokens);
      expect(stored()).toEqual(tokens);

      expect(auth(loggedIn, logout())).toEqual({ accessToken: "", refreshToken: "" });
      expect(stored()).toEqual({ accessToken: "", refreshToken: "" });
    }
  });
});

describe("bookings form", () => {
  afterEach(() => vi.useRealTimers());

  it("starts with today and tomorrow", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T12:00:00+01:00") });
    vi.resetModules();
    const { default: fresh } = await import("../../src/redux/bookingsFormSlice");
    expect(fresh(undefined, start)).toEqual({ from: "2026-12-31", to: "2027-01-01", name: "" });
  });

  it("remembers what is searched", () => {
    const state = [setBookingsFormFrom("2027-03-01"), setBookingsFormTo("2027-03-05"), setBookingsFormName("rossi")]
      .reduce(bookingsForm, undefined);
    expect(state).toEqual({ from: "2027-03-01", to: "2027-03-05", name: "rossi" });
  });
});

describe("dialogs", () => {
  it("opens one over the other, goes back and closes all", () => {
    const opened = [
      showDialog({ dialogType: "istat" }),
      showBookingDialog({ id: "1" }),
      showBookingDialog({ tileId: "1-1" }),
      showClientDialog({ bookingId: "1", clientId: "2" }),
    ].reduce(dialog, undefined);

    expect(opened).toEqual({ dialogs: [
      { type: "istat" }, { type: "booking", id: "1" }, { type: "booking", tile: "1-1" }, { type: "client", bookingId: "1", clientId: "2" },
    ] });
    expect(dialog(opened, goBack()).dialogs).toEqual(opened?.dialogs.slice(0, 3));
    expect(dialog(opened, closeAll())).toEqual({ dialogs: [] });
    expect(dialog(undefined, start)).toEqual({ dialogs: [] });
  });
});

describe("page", () => {
  it("opens and closes the drawer", () => {
    const closed = drawer(undefined, start);
    const opened = drawer(closed, toggle());
    expect([closed, opened, drawer(opened, toggle())]).toEqual([{ open: false }, { open: true }, { open: false }]);
  });

  it("counts the requests to adjust the layout, and dims the surface", () => {
    const state = [addAdjustRequest(), addAdjustRequest(), setSurfaceDim(true)].reduce(layout, undefined);
    expect(state).toEqual({ adjustLayoutRequestId: 2, surfaceDim: true });
    expect(layout(undefined, start)).toEqual({ adjustLayoutRequestId: 0, surfaceDim: false });
  });

  it("knows whether there are changes that were not saved", () => {
    expect(edits(undefined, start)).toEqual({ unsaved: [] });
    const both = edits(edits(undefined, addUnsaved("a")), addUnsaved("b"));
    expect(both).toEqual({ unsaved: ["a", "b"] });
    expect(edits(both, removeUnsaved("a"))).toEqual({ unsaved: ["b"] });
  });

  it("remembers how far the page is scrolled", () => {
    expect(scroll(undefined, start)).toEqual({ top: 0 });
    expect(scroll(undefined, set({ top: 15 }))).toEqual({ top: 15 });
  });

  it("shows a message and hides it, keeping its text while it disappears", () => {
    expect(snackbar(undefined, start)).toEqual({ message: { type: "error" }, show: false });
    const shown = snackbar(undefined, show({ type: "info", message: "Hi" }));
    expect(shown).toEqual({ message: { type: "info", message: "Hi" }, show: true });
    expect(snackbar(shown, hide())).toEqual({ message: { type: "info", message: "Hi" }, show: false });
  });
});

describe("user", () => {
  it("knows who is logged in", () => {
    expect(user(undefined, start)).toEqual({ username: "", structure: "" });
    expect(user(undefined, loaded)).toEqual({ username: "reception", visibleName: "Reception", structure: "Hotel di Prova" });
  });

  it("takes a new visible name, or none", () => {
    const state = user(undefined, loaded);
    expect(user(state, apiAction("updateVisibleName", "fulfilled", null, { visibleName: "Anna" })).visibleName).toBe("Anna");
    expect(user(state, apiAction("updateVisibleName", "fulfilled", null, { visibleName: null })).visibleName).toBeUndefined();
  });

  it("keeps the colour of the structure for the next start", () => {
    const stored = () => window.localStorage.getItem("themeColor");
    const arrives = (themeColor?: string) => apiAction("getCurrentUser", "fulfilled", { ...createData().user, themeColor });

    const red = user(undefined, arrives("#A43944"));
    expect([red.themeColor, stored()]).toEqual(["#A43944", "#A43944"]);
    expect([user(red, arrives()).themeColor, stored()]).toEqual([undefined, null]);

    const blue = user(red, apiAction("updateTheme", "fulfilled", null, { color: "#2B5CAD" }));
    expect([blue.themeColor, stored()]).toEqual(["#2B5CAD", "#2B5CAD"]);
    expect([user(blue, apiAction("updateTheme", "fulfilled", null, { color: null })).themeColor, stored()]).toEqual([undefined, null]);
  });

  it("tries a colour without keeping it", () => {
    const red = user(undefined, previewColor("#A43944"));
    expect([red.previewColor, red.themeColor, window.localStorage.getItem("themeColor")]).toEqual(["#A43944", undefined, null]);
    expect(user(red, previewColor(undefined)).previewColor).toBeUndefined();
  });

  it.each([
    ["#A43944", "#A43944"], ["a43944", "#A43944"], [" #a43944 ", "#A43944"],
    ["", undefined], ["#A4394", undefined], ["#A439444", undefined], ["#A4394G", undefined], ["red", undefined], ["x#A43944", undefined],
  ])("reads the colour %j as %j", (text, color) => {
    expect(parseColor(text)).toBe(color);
  });
});

describe("room types and rates", () => {
  it.each([["types", roomTypes], ["rates", roomRates]] as const)("follows the request of the %s", (_, reducer) => {
    const initial = reducer(undefined, start);
    expect(initial).toEqual({ data: {}, status: "idle" });
    const pending = reducer(initial as never, apiAction("getCurrentUser", "pending"));
    expect(pending.status).toBe("loading");
    expect(reducer(pending as never, loaded).status).toBe("idle");
    expect(reducer(pending as never, apiAction("getCurrentUser", "rejected")).status).toBe("failed");
  });

  it("replaces the previous ones", () => {
    const types = roomTypes({ status: "idle", data: { Old: { minOccupancy: 1, maxOccupancy: 1 } } }, loaded);
    expect(Object.keys(types.data)).toEqual(["Camera Singola", "Camera Matrimoniale", "Camera Tripla", "Suite"]);
    expect(types.data["Camera Tripla"]).toEqual({ minOccupancy: 2, maxOccupancy: 3 });

    const rates = roomRates({ status: "idle", data: { old: { baseBoard: "BB" } } }, loaded);
    expect(rates.data).toEqual({ "rate-bb": { baseBoard: "BB" }, "rate-hb": { baseBoard: "HB" }, "rate-ro": { baseBoard: "RO" } });
  });
});

describe("floors", () => {
  const state = floors(undefined, loaded);

  it("loads them", () => {
    expect(floors(undefined, start)).toEqual({ data: {} });
    expect(state.data).toEqual({ 1: { id: 1, name: "piano terra" }, 2: { id: 2, name: "primo piano" } });
  });

  it("adds, renames and deletes them", () => {
    expect(floors(state, apiAction("postFloor", "fulfilled", { id: 3, name: "attico", rooms: [] })).data[3]).toEqual({ id: 3, name: "attico" });
    expect(floors(state, apiAction("putFloor", "fulfilled", { id: 2, name: "secondo piano", rooms: [] })).data[2].name).toBe("secondo piano");
    expect(floors(state, apiAction("deleteFloor", "fulfilled", null, 1)).data).toEqual({ 2: { id: 2, name: "primo piano" } });
  });

  it("ignores changes of a floor it does not know", () => {
    expect(floors(state, apiAction("putFloor", "fulfilled", { id: 9, name: "x", rooms: [] }))).toEqual(state);
    expect(floors(state, apiAction("deleteFloor", "fulfilled", null, 9))).toEqual(state);
  });
});

describe("rooms", () => {
  const state = rooms(undefined, loaded);

  it("loads the rooms of all floors", () => {
    expect(rooms(undefined, start)).toEqual({ data: {} });
    expect(Object.keys(state.data)).toEqual(["1", "2", "3", "4", "5"]);
    expect(state.data[4]).toEqual({ floorId: 2, number: "201", type: "Camera Tripla" });
  });

  it("forgets them while they are loaded again", () => {
    expect(rooms(state, apiAction("getCurrentUser", "pending"))).toEqual({ data: {} });
  });

  it("adds, changes and deletes one", () => {
    const room = { id: 6, floorId: 2, number: "203", type: "Suite" };
    expect(rooms(state, apiAction("postRoom", "fulfilled", room)).data[6]).toMatchObject({ floorId: 2, number: "203", type: "Suite" });
    expect(rooms(state, apiAction("putRoom", "fulfilled", { ...room, id: 5 })).data[5]).toMatchObject({ number: "203" });
    expect(Object.keys(rooms(state, apiAction("deleteRoom", "fulfilled", null, 2)).data)).toEqual(["1", "3", "4", "5"]);
  });

  it("deletes the rooms of a deleted floor", () => {
    expect(Object.keys(rooms(state, apiAction("deleteFloor", "fulfilled", null, 1)).data)).toEqual(["4", "5"]);
  });
});
