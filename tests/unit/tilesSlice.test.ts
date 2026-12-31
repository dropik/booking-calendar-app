import { describe, expect, it } from "vitest";

import reducer, {
  addColorizedBookings, drop, grab, move, setColor, tryUnassignGrabbed, unassign, undoChanges,
  type ColoredBooking, type State,
} from "../../src/redux/tilesSlice";
import { apiAction } from "./actions";

const empty = reducer(undefined, { type: "start" });

type TileInput = { id: string, from?: string, nights?: number, roomId?: number };

function booking(id: string, tiles: TileInput[], extra: Partial<ColoredBooking> = {}): ColoredBooking {
  return {
    id,
    status: "new",
    name: `Booking ${id}`,
    lastModified: "2027-02-01",
    from: "2027-03-10",
    to: "2027-03-12",
    deposit: 0,
    depositConfirmed: false,
    isBankTransfer: false,
    color: "booking1",
    tiles: tiles.map(tile => ({
      from: "2027-03-10", nights: 2, roomType: "Suite", persons: 2, rateId: "rate", ...tile,
    })),
    ...extra,
  };
}

function withBookings(...bookings: ColoredBooking[]): State {
  return reducer(empty, addColorizedBookings(bookings));
}

function run(state: State, ...actions: Parameters<typeof reducer>[1][]): State {
  return actions.reduce(reducer, state);
}

/** What each room holds, day by day. Free days are left out. */
function occupied(state: State): Record<string, Record<string, string>> {
  return Object.fromEntries(Object.entries(state.assignedMap).map(([roomId, days]) => (
    [roomId, Object.fromEntries(Object.entries(days).filter(([, tile]) => tile !== undefined))]
  ))) as Record<string, Record<string, string>>;
}

/** The tiles without a room, day by day. */
function waiting(state: State): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(state.unassignedMap).map(([day, tiles]) => [day, Object.keys(tiles)]).filter(([, tiles]) => tiles.length > 0)
  );
}

const grabTile = (tileId: string) => grab({ tileId, mouseY: 0 });

describe("loading bookings", () => {
  it("starts with nothing", () => {
    expect(empty).toEqual({
      status: "idle", data: {}, assignedMap: {}, unassignedMap: {}, bookingsMap: {}, roomChanges: {}, colorChanges: {},
    });
  });

  it.each([
    ["pending", "loading"],
    ["fulfilled", "idle"],
    ["rejected", "failed"],
  ] as const)("follows the request: %s", (phase, status) => {
    expect(reducer({ ...empty, status: "idle" }, apiAction("getBookings", phase)).status).toBe(status);
    expect(reducer({ ...empty, status: "loading" }, apiAction("getBookings", phase)).status).toBe(status);
  });

  it("keeps the data of the tile and of its booking together", () => {
    const state = withBookings(booking("a", [{ id: "a1", roomId: 1 }], {
      name: "Mario Rossi", color: "booking4", deposit: 50, depositConfirmed: true, isBankTransfer: true,
    }));

    expect(state.data).toEqual({
      a1: {
        id: "a1", bookingId: "a", name: "Mario Rossi", from: "2027-03-10", nights: 2, roomType: "Suite", persons: 2,
        color: "booking4", roomId: 1, rateId: "rate", deposit: 50, depositConfirmed: true, isBankTransfer: true,
      },
    });
    expect(state.bookingsMap).toEqual({ a: ["a1"] });
  });

  it("puts tiles with a room in it, and the others among the not assigned", () => {
    const state = withBookings(
      booking("a", [{ id: "a1", roomId: 1 }, { id: "a2" }]),
      booking("b", [{ id: "b1", from: "2027-03-11" }]),
      booking("c", [{ id: "c1", from: "2027-03-12", roomId: 1 }]),
    );

    expect(occupied(state)).toEqual({
      1: { "2027-03-10": "a1", "2027-03-11": "a1", "2027-03-12": "c1", "2027-03-13": "c1" },
    });
    expect(waiting(state)).toEqual({ "2027-03-10": ["a2"], "2027-03-11": ["a2", "b1"], "2027-03-12": ["b1"] });
  });

  it.each([
    ["the start of daylight saving time", "2027-03-27", ["2027-03-27", "2027-03-28", "2027-03-29"]],
    ["the end of daylight saving time", "2027-10-30", ["2027-10-30", "2027-10-31", "2027-11-01"]],
    ["the end of the year", "2026-12-30", ["2026-12-30", "2026-12-31", "2027-01-01"]],
  ])("takes every day of a stay across %s", (_, from, days) => {
    const state = withBookings(booking("a", [{ id: "a1", from, nights: 3, roomId: 1 }, { id: "a2", from, nights: 3 }]));

    expect(Object.keys(occupied(state)[1])).toEqual(days);
    expect(Object.keys(waiting(state))).toEqual(days);
  });

  it("ignores a cancelled booking", () => {
    const state = withBookings(booking("a", [{ id: "a1", roomId: 1 }, { id: "a2" }], { status: "cancelled" }));
    expect(state).toEqual(empty);
  });

  it("removes a booking that was cancelled meanwhile", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }, { id: "a2" }]), booking("b", [{ id: "b1", roomId: 2 }])),
      addColorizedBookings([booking("a", [{ id: "a1", roomId: 1 }, { id: "a2" }], { status: "cancelled" })]),
    );

    expect(occupied(state)).toEqual({ 1: {}, 2: { "2027-03-10": "b1", "2027-03-11": "b1" } });
    expect(waiting(state)).toEqual({});
    expect(Object.keys(state.data)).toEqual(["b1"]);
    expect(Object.keys(state.bookingsMap)).toEqual(["b"]);
  });

  it("keeps the booking that follows a cancelled one in the same room", () => {
    const first = booking("a", [{ id: "a1", roomId: 1 }]);
    const state = run(
      withBookings(first, booking("b", [{ id: "b1", from: "2027-03-12", roomId: 1 }])),
      addColorizedBookings([{ ...first, status: "cancelled" }]),
    );
    expect(occupied(state)).toEqual({ 1: { "2027-03-12": "b1", "2027-03-13": "b1" } });
  });

  it("replaces a booking that arrives again with other dates, rooms and tiles", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }, { id: "a2" }])),
      addColorizedBookings([booking("a", [{ id: "a1", from: "2027-03-20", nights: 1 }, { id: "a3", nights: 1, roomId: 2 }])]),
    );

    expect(occupied(state)).toEqual({ 1: {}, 2: { "2027-03-10": "a3" } });
    expect(waiting(state)).toEqual({ "2027-03-20": ["a1"] });
    expect(Object.keys(state.data)).toEqual(["a1", "a3"]);
    expect(state.bookingsMap).toEqual({ a: ["a1", "a3"] });
  });

  it("shows a booking in the room that another one leaves", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", roomId: 2 }])),
      addColorizedBookings([booking("a", [{ id: "a1", roomId: 2 }]), booking("b", [{ id: "b1", roomId: 1 }])]),
    );
    expect(occupied(state)).toEqual({ 1: { "2027-03-10": "b1", "2027-03-11": "b1" }, 2: { "2027-03-10": "a1", "2027-03-11": "a1" } });
  });

  it("keeps a booking in its room when the one that was there before is loaded later", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }])),
      addColorizedBookings([booking("b", [{ id: "b1", roomId: 1 }])]),
      addColorizedBookings([booking("a", [{ id: "a1", roomId: 2 }])]),
    );
    expect(occupied(state)).toEqual({ 1: { "2027-03-10": "b1", "2027-03-11": "b1" }, 2: { "2027-03-10": "a1", "2027-03-11": "a1" } });
  });

  it("prepares an empty row for every room, without touching the occupied ones", () => {
    const floors = [{ id: 1, name: "a", rooms: [{ id: 1 }, { id: 2 }] }, { id: 2, name: "b", rooms: [{ id: 3 }] }];
    const state = reducer(
      withBookings(booking("a", [{ id: "a1", nights: 1, roomId: 1 }])), apiAction("getCurrentUser", "fulfilled", { floors })
    );
    expect(occupied(state)).toEqual({ 1: { "2027-03-10": "a1" }, 2: {}, 3: {} });
  });

  it("prepares an empty row for a new room, without touching an existing one", () => {
    const state = withBookings(booking("a", [{ id: "a1", nights: 1, roomId: 1 }]));
    expect(occupied(reducer(state, apiAction("postRoom", "fulfilled", { id: 7 })))).toEqual({ 1: { "2027-03-10": "a1" }, 7: {} });
    expect(occupied(reducer(state, apiAction("postRoom", "fulfilled", { id: 1 })))).toEqual({ 1: { "2027-03-10": "a1" } });
  });
});

describe("grabbing a tile", () => {
  const rooms = apiAction("getCurrentUser", "fulfilled", { floors: [{ id: 1, name: "a", rooms: [{ id: 1 }, { id: 2 }, { id: 3 }] }] });

  it("offers the rooms that are free for the whole stay", () => {
    const state = run(
      withBookings(
        booking("a", [{ id: "a1", nights: 3, roomId: 1 }]),
        booking("b", [{ id: "b1", from: "2027-03-12", nights: 1, roomId: 2 }]),
        booking("c", [{ id: "c1", from: "2027-03-13", nights: 1, roomId: 3 }]),
      ),
      rooms,
      grabTile("a1"),
    );

    expect(state.grabbedTile).toBe("a1");
    expect(occupied(state)).toEqual({
      1: { "2027-03-10": "a1", "2027-03-11": "a1", "2027-03-12": "a1" },
      2: { "2027-03-12": "b1" },
      3: { "2027-03-10": "dropzone", "2027-03-11": "dropzone", "2027-03-12": "dropzone", "2027-03-13": "c1" },
    });
  });

  it("does not offer a room that is taken on the first or in the middle of the stay", () => {
    const state = run(
      withBookings(
        booking("a", [{ id: "a1", nights: 3 }]),
        booking("b", [{ id: "b1", from: "2027-03-09", roomId: 1 }]),
        booking("c", [{ id: "c1", from: "2027-03-11", nights: 1, roomId: 2 }]),
      ),
      rooms,
      grabTile("a1"),
    );

    expect(occupied(state)).toEqual({
      1: { "2027-03-09": "b1", "2027-03-10": "b1" },
      2: { "2027-03-11": "c1" },
      3: { "2027-03-10": "dropzone", "2027-03-11": "dropzone", "2027-03-12": "dropzone" },
    });
  });

  it("takes the offers back when the tile is dropped", () => {
    const before = run(
      withBookings(booking("a", [{ id: "a1", nights: 3, roomId: 1 }]), booking("b", [{ id: "b1", from: "2027-03-13", roomId: 2 }])),
      rooms,
    );
    const state = run(before, grabTile("a1"), drop({ tileId: "a1" }));

    expect(state.grabbedTile).toBeUndefined();
    expect(occupied(state)).toEqual(occupied(before));
  });

  it("can drop a tile that disappeared while it was held", () => {
    const original = booking("a", [{ id: "a1", roomId: 1 }]);
    const state = run(
      withBookings(original), grabTile("a1"), addColorizedBookings([{ ...original, status: "cancelled" }]), drop({ tileId: "a1" }),
    );
    expect(state.grabbedTile).toBeUndefined();
  });
});

describe("moving a tile", () => {
  it("moves the held tile to another room", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", from: "2027-03-20", roomId: 2 }])),
      grabTile("a1"), move({ newY: 2 }), drop({ tileId: "a1" }),
    );

    expect(occupied(state)).toEqual({
      1: {}, 2: { "2027-03-10": "a1", "2027-03-11": "a1", "2027-03-20": "b1", "2027-03-21": "b1" },
    });
    expect(state.data.a1.roomId).toBe(2);
    expect(state.roomChanges).toEqual({ a1: { originalRoom: 1, newRoom: 2 } });
  });

  it("gives a room to a tile that had none", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1" }]), booking("b", [{ id: "b1", roomId: 2, from: "2027-03-20" }])),
      grabTile("a1"), move({ newY: 2 }), drop({ tileId: "a1" }),
    );

    expect(occupied(state)[2]).toMatchObject({ "2027-03-10": "a1", "2027-03-11": "a1" });
    expect(waiting(state)).toEqual({});
    expect(state.data.a1.roomId).toBe(2);
    expect(state.roomChanges).toEqual({ a1: { originalRoom: undefined, newRoom: 2 } });
  });

  it("can move to a room that nobody has used yet", () => {
    const state = run(withBookings(booking("a", [{ id: "a1", roomId: 1 }])), grabTile("a1"), move({ newY: 9 }));
    expect(occupied(state)).toEqual({ 1: {}, 9: { "2027-03-10": "a1", "2027-03-11": "a1" } });
  });

  it.each([
    ["first", "2027-03-09"],
    ["last", "2027-03-11"],
  ])("refuses a room that is taken on the %s night", (_, from) => {
    const before = withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", from, roomId: 2 }]));
    const state = run(before, grabTile("a1"), move({ newY: 2 }), drop({ tileId: "a1" }));

    expect(occupied(state)).toEqual(occupied(before));
    expect(state.data.a1.roomId).toBe(1);
    expect(state.roomChanges).toEqual({});
  });

  it("fits between two bookings that leave just enough nights", () => {
    const state = run(
      withBookings(
        booking("a", [{ id: "a1", roomId: 1 }]),
        booking("b", [{ id: "b1", from: "2027-03-08", roomId: 2 }]),
        booking("c", [{ id: "c1", from: "2027-03-12", roomId: 2 }]),
      ),
      grabTile("a1"), move({ newY: 2 }),
    );
    expect(occupied(state)[2]).toEqual({
      "2027-03-08": "b1", "2027-03-09": "b1", "2027-03-10": "a1", "2027-03-11": "a1", "2027-03-12": "c1", "2027-03-13": "c1",
    });
  });

  it("does nothing when the tile is dropped in its own room", () => {
    const before = withBookings(booking("a", [{ id: "a1", roomId: 1 }]));
    const state = run(before, grabTile("a1"), move({ newY: 1 }), drop({ tileId: "a1" }));

    expect(occupied(state)).toEqual(occupied(before));
    expect(state.roomChanges).toEqual({});
  });

  it("does nothing when no tile is held", () => {
    const before = withBookings(booking("a", [{ id: "a1", roomId: 1 }]));
    expect(run(before, move({ newY: 2 }), tryUnassignGrabbed())).toEqual(before);
  });

  it("remembers the first room over several moves", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }])), grabTile("a1"), move({ newY: 2 }), move({ newY: 3 })
    );
    expect(state.roomChanges).toEqual({ a1: { originalRoom: 1, newRoom: 3 } });
  });

  it("has nothing to save when the tile is back in its first room", () => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }])), grabTile("a1"), move({ newY: 2 }), move({ newY: 1 })
    );
    expect(state.roomChanges).toEqual({});
    expect(occupied(state)[1]).toEqual({ "2027-03-10": "a1", "2027-03-11": "a1" });
  });
});

describe("taking a tile out of its room", () => {
  const before = withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", from: "2027-03-11", nights: 1 }]));

  it.each([
    ["from the menu", [unassign({ tileId: "a1" })]],
    ["by dropping it on the not assigned", [grabTile("a1"), tryUnassignGrabbed()]],
  ])("moves it to the not assigned %s", (_, actions) => {
    const state = run(before, ...actions);

    expect(occupied(state)).toEqual({ 1: {} });
    expect(waiting(state)).toEqual({ "2027-03-10": ["a1"], "2027-03-11": ["b1", "a1"] });
    expect(state.data.a1.roomId).toBeUndefined();
    expect(state.roomChanges).toEqual({ a1: { originalRoom: 1, newRoom: undefined } });
  });

  it.each([
    ["from the menu", [unassign({ tileId: "b1" })]],
    ["by dropping it on the not assigned", [grabTile("b1"), tryUnassignGrabbed(), drop({ tileId: "b1" })]],
  ])("does nothing to a tile without a room %s", (_, actions) => {
    const state = run(before, ...actions);
    expect(occupied(state)).toEqual(occupied(before));
    expect(waiting(state)).toEqual(waiting(before));
    expect(state.roomChanges).toEqual({});
  });

  it.each([
    ["from the menu", [unassign({ tileId: "b1" })]],
    ["by dropping it on the not assigned", [tryUnassignGrabbed()]],
  ])("has nothing to save when the tile had no room at first %s", (_, actions) => {
    const state = run(before, grabTile("b1"), move({ newY: 2 }), ...actions);
    expect(state.roomChanges).toEqual({});
    expect(waiting(state)).toEqual({ "2027-03-11": ["b1"] });
  });
});

describe("colours", () => {
  const before = withBookings(booking("a", [{ id: "a1" }, { id: "a2" }]), booking("b", [{ id: "b1" }]));

  it("gives the colour to every tile of the booking", () => {
    const state = run(before, setColor({ tileId: "a1", color: "booking3" }));

    expect(state.data.a1.color).toBe("booking3");
    expect(state.data.a2.color).toBe("booking3");
    expect(state.data.b1.color).toBe("booking1");
    expect(state.colorChanges).toEqual({ a: { originalColor: "booking1", newColor: "booking3" } });
  });

  it("remembers the first colour over several changes", () => {
    const state = run(before, setColor({ tileId: "a1", color: "booking3" }), setColor({ tileId: "a2", color: "booking4" }));
    expect(state.colorChanges).toEqual({ a: { originalColor: "booking1", newColor: "booking4" } });
  });

  it("has nothing to save when the first colour is back", () => {
    const state = run(before, setColor({ tileId: "a1", color: "booking3" }), setColor({ tileId: "a1", color: "booking1" }));
    expect(state).toEqual(before);
  });
});

describe("loading bookings again with unsaved changes", () => {
  const a = (roomId?: number, extra?: Partial<ColoredBooking>) => booking("a", [{ id: "a1", roomId }], extra);
  const b = (roomId?: number, extra?: Partial<ColoredBooking>) => booking("b", [{ id: "b1", roomId }], extra);
  const c = (roomId?: number, extra?: Partial<ColoredBooking>) => booking("c", [{ id: "c1", roomId }], extra);
  const load = (...bookings: ColoredBooking[]) => addColorizedBookings(bookings);
  const moveTo = (tileId: string, roomId: number) => [grabTile(tileId), move({ newY: roomId }), drop({ tileId })];
  const stay = (tileId: string) => ({ "2027-03-10": tileId, "2027-03-11": tileId });

  it.each([
    ["to another room", a(1), moveTo("a1", 2), { originalRoom: 1, newRoom: 2 }],
    ["out of its room", a(1), [unassign({ tileId: "a1" })], { originalRoom: 1, newRoom: undefined }],
    ["to its first room", a(), moveTo("a1", 2), { originalRoom: undefined, newRoom: 2 }],
  ])("keeps a move %s, which can still be undone", (_, original, actions, change) => {
    const before = withBookings(original, b(3));
    const changed = run(before, ...actions);
    const state = run(changed, load(original, b(3, { deposit: 70 })));

    expect(state.data.b1.deposit).toBe(70);
    expect(state.data.a1.roomId).toBe(change.newRoom);
    expect(occupied(state)).toEqual(occupied(changed));
    expect(waiting(state)).toEqual(waiting(changed));
    expect(state.roomChanges).toEqual({ a1: change });
    expect(state.droppedChanges).toBeUndefined();

    const undone = reducer(state, undoChanges());
    expect(occupied(undone)).toEqual(occupied(changed.assignedMap[2] ? { ...before, assignedMap: { ...before.assignedMap, 2: {} } } : before));
    expect(waiting(undone)).toEqual(waiting(before));
  });

  it("keeps the change of a booking that is not among the loaded ones", () => {
    const changed = run(withBookings(a(1), b(3)), ...moveTo("a1", 2));
    const state = run(changed, load(b(3)));
    expect(occupied(state)).toEqual(occupied(changed));
    expect(state.roomChanges).toEqual(changed.roomChanges);
  });

  it("keeps bookings that exchanged their rooms", () => {
    const changed = run(withBookings(a(1), b(2)), unassign({ tileId: "a1" }), ...moveTo("b1", 1), ...moveTo("a1", 2));
    const state = run(changed, load(a(1), b(2)));

    expect(occupied(state)).toEqual({ 1: stay("b1"), 2: stay("a1") });
    expect(state.roomChanges).toEqual({ a1: { originalRoom: 1, newRoom: 2 }, b1: { originalRoom: 2, newRoom: 1 } });
    expect(state.droppedChanges).toBeUndefined();
  });

  it("has nothing left to save when the booking is already in its new room", () => {
    const state = run(withBookings(a(1)), ...moveTo("a1", 2), load(a(2)));
    expect(occupied(state)).toEqual({ 1: {}, 2: stay("a1") });
    expect(state.roomChanges).toEqual({});
    expect(state.droppedChanges).toBeUndefined();
  });

  it.each([
    ["was cancelled", a(1, { status: "cancelled" }), {}, {}],
    ["has other dates", booking("a", [{ id: "a2", from: "2027-03-20", nights: 1, roomId: 1 }]), { "2027-03-20": "a2" }, {}],
    ["was moved by someone else", a(3), {}, { 3: stay("a1") }],
  ])("drops the move of a booking that %s, and tells it", (_, loaded, first, third) => {
    const state = run(withBookings(a(1), b(4)), unassign({ tileId: "b1" }), ...moveTo("a1", 2), load(loaded, b(4)));

    expect(occupied(state)).toEqual({ 1: first, 2: {}, 4: {}, ...third });
    expect(waiting(state)).toEqual({ "2027-03-10": ["b1"], "2027-03-11": ["b1"] });
    expect(Object.keys(state.roomChanges)).toEqual(["b1"]);
    expect(state.droppedChanges).toEqual(["Booking a"]);
  });

  it("drops the move to a room that was given to another booking", () => {
    const state = run(withBookings(a(1), b()), ...moveTo("a1", 2), load(a(1), b(2)));

    expect(occupied(state)).toEqual({ 1: stay("a1"), 2: stay("b1") });
    expect(waiting(state)).toEqual({});
    expect(state.data.a1.roomId).toBe(1);
    expect(state.roomChanges).toEqual({});
    expect(state.droppedChanges).toEqual(["Booking a"]);
  });

  it("puts a booking without a room back among the not assigned when its new room was given to another one", () => {
    const state = run(withBookings(a(), b()), ...moveTo("a1", 2), load(a(), b(2)));
    expect(occupied(state)).toEqual({ 2: stay("b1") });
    expect(waiting(state)).toEqual({ "2027-03-10": ["a1"], "2027-03-11": ["a1"] });
  });

  it("drops also the move to a room that does not get free any more", () => {
    // a goes from 1 to 2, and b takes its place, but meanwhile c got the room 2
    const changed = run(withBookings(b(), a(1), c()), ...moveTo("a1", 2), ...moveTo("b1", 1));
    const state = run(changed, load(b(), a(1), c(2)));

    expect(occupied(state)).toEqual({ 1: stay("a1"), 2: stay("c1") });
    expect(waiting(state)).toEqual({ "2027-03-10": ["b1"], "2027-03-11": ["b1"] });
    expect(state.roomChanges).toEqual({});
    expect(state.droppedChanges).toEqual(["Booking a", "Booking b"]);
  });

  it("forgets the dropped changes when the bookings are loaded once more", () => {
    const state = run(withBookings(a(1)), ...moveTo("a1", 2), load(a(3)), load(a(3)));
    expect(state.droppedChanges).toBeUndefined();
  });

  it.each([
    ["keeps the colour that was chosen", "booking1", "booking5", { a: { originalColor: "booking1", newColor: "booking5" } }, undefined],
    ["has nothing left to save when the booking already has the colour", "booking5", "booking5", {}, undefined],
    ["drops the colour when someone else chose another one", "booking6", "booking6", {}, ["Booking a"]],
  ] as const)("%s", (_, loaded, shown, changes, dropped) => {
    const tiles = [{ id: "a1" }, { id: "a2" }];
    const state = run(
      withBookings(booking("a", tiles)), setColor({ tileId: "a1", color: "booking5" }), load(booking("a", tiles, { color: loaded })),
    );
    expect([state.data.a1.color, state.data.a2.color]).toEqual([shown, shown]);
    expect(state.colorChanges).toEqual(changes);
    expect(state.droppedChanges).toEqual(dropped);
  });

  it("names a booking once when it loses its room and its colour", () => {
    const state = run(
      withBookings(a(1)), ...moveTo("a1", 2), setColor({ tileId: "a1", color: "booking5" }), load(a(1, { status: "cancelled" })),
    );
    expect(state.colorChanges).toEqual({});
    expect(state.droppedChanges).toEqual(["Booking a"]);
  });

  it("keeps offering the free rooms for a tile that is held", () => {
    const state = run(withBookings(a(1), b(2), c(3)), unassign({ tileId: "b1" }), grabTile("a1"), load(a(1), b(2), c()));

    expect(state.grabbedTile).toBe("a1");
    expect(occupied(state)).toEqual({ 1: stay("a1"), 2: stay("dropzone"), 3: stay("dropzone") });
    expect(occupied(reducer(state, drop({ tileId: "a1" })))).toEqual({ 1: stay("a1"), 2: {}, 3: {} });
  });

  it("offers nothing any more when the held tile is gone", () => {
    const newRoom = apiAction("postRoom", "fulfilled", { id: 2 });
    const state = run(withBookings(a(1)), newRoom, grabTile("a1"), load(a(1, { status: "cancelled" })));
    expect(state.grabbedTile).toBeUndefined();
    expect(occupied(state)).toEqual({ 1: {}, 2: {} });
  });
});

describe("undoing and saving", () => {
  it("puts everything back where it was", () => {
    const before = withBookings(
      booking("a", [{ id: "a1", roomId: 1 }, { id: "a2", roomId: 2 }]),
      booking("b", [{ id: "b1", from: "2027-03-20" }]),
      booking("c", [{ id: "c1", from: "2027-03-25", roomId: 3 }]),
    );
    const changed = run(
      before,
      grabTile("a1"), move({ newY: 3 }), drop({ tileId: "a1" }),
      unassign({ tileId: "a2" }),
      grabTile("b1"), move({ newY: 1 }), drop({ tileId: "b1" }),
      setColor({ tileId: "a1", color: "booking8" }),
    );
    expect(Object.keys(changed.roomChanges)).toEqual(["a1", "a2", "b1"]);

    const state = reducer(changed, undoChanges());

    expect(state.data).toEqual(before.data);
    expect(occupied(state)).toEqual(occupied(before));
    expect(waiting(state)).toEqual(waiting(before));
    expect(state.roomChanges).toEqual({});
    expect(state.colorChanges).toEqual({});
  });

  it("puts back tiles that exchanged their rooms", () => {
    const before = withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", roomId: 2 }]));
    const changed = run(
      before,
      unassign({ tileId: "a1" }),
      grabTile("b1"), move({ newY: 1 }), drop({ tileId: "b1" }),
      grabTile("a1"), move({ newY: 2 }), drop({ tileId: "a1" }),
    );
    expect(occupied(changed)).toEqual({ 1: { "2027-03-10": "b1", "2027-03-11": "b1" }, 2: { "2027-03-10": "a1", "2027-03-11": "a1" } });

    expect(occupied(reducer(changed, undoChanges()))).toEqual(occupied(before));
  });

  it("keeps the changes once they are saved, with nothing left to save or undo", () => {
    const changed = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }])),
      grabTile("a1"), move({ newY: 2 }), drop({ tileId: "a1" }),
      setColor({ tileId: "a1", color: "booking8" }),
    );
    const state = run(
      changed, apiAction("postAssignments", "fulfilled", null, { colors: { a: "booking8" }, rooms: { a1: 2 } }), undoChanges()
    );

    expect(state.data.a1).toMatchObject({ roomId: 2, color: "booking8" });
    expect(state.roomChanges).toEqual({});
    expect(state.colorChanges).toEqual({});
  });

  const saved = (rooms: Record<string, number | null>, colors: Record<string, string> = {}) => (
    apiAction("postAssignments", "fulfilled", null, { colors, rooms })
  );

  it("has nothing left to save when a tile without a room is saved", () => {
    const state = run(withBookings(booking("a", [{ id: "a1", roomId: 1 }])), unassign({ tileId: "a1" }), saved({ a1: null }));
    expect(state.roomChanges).toEqual({});
  });

  it("keeps the changes that were not sent", () => {
    const changed = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }]), booking("b", [{ id: "b1", roomId: 2 }])),
      unassign({ tileId: "a1" }), unassign({ tileId: "b1" }),
      setColor({ tileId: "a1", color: "booking3" }), setColor({ tileId: "b1", color: "booking4" }),
    );
    const state = run(changed, saved({ a1: null }, { b: "booking4" }));
    expect(state.roomChanges).toEqual({ b1: { originalRoom: 2, newRoom: undefined } });
    expect(state.colorChanges).toEqual({ a: { originalColor: "booking1", newColor: "booking3" } });
  });

  it.each([
    ["to a third room", 3],
    ["back to the first one", 1],
  ])("still has to save a tile that is moved %s while it is saved", (_, newY) => {
    const state = run(
      withBookings(booking("a", [{ id: "a1", roomId: 1 }])),
      grabTile("a1"), move({ newY: 2 }), setColor({ tileId: "a1", color: "booking3" }),
      move({ newY }), setColor({ tileId: "a1", color: "booking1" }), drop({ tileId: "a1" }),
      saved({ a1: 2 }, { a: "booking3" }),
    );
    expect(state.roomChanges).toEqual({ a1: { originalRoom: 2, newRoom: newY } });
    expect(state.colorChanges).toEqual({ a: { originalColor: "booking3", newColor: "booking1" } });
  });

  it("forgets a booking that was cancelled while it was saved", () => {
    const original = booking("a", [{ id: "a1", roomId: 1 }]);
    const state = run(withBookings(original), addColorizedBookings([{ ...original, status: "cancelled" }]), saved({ a1: 2 }, { a: "booking3" }));
    expect(state.roomChanges).toEqual({});
    expect(state.colorChanges).toEqual({});
  });

  it("keeps the changes to save when saving fails", () => {
    const changed = run(withBookings(booking("a", [{ id: "a1", roomId: 1 }])), unassign({ tileId: "a1" }));
    expect(run(changed, apiAction("postAssignments", "pending"), apiAction("postAssignments", "rejected"))).toEqual(changed);
  });
});
