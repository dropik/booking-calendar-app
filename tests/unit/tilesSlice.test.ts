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

  it("drops the unsaved changes of a booking that arrives again, and only those", () => {
    const original = booking("a", [{ id: "a1", roomId: 1 }]);
    const state = run(
      withBookings(original, booking("b", [{ id: "b1", roomId: 2 }])),
      unassign({ tileId: "a1" }),
      unassign({ tileId: "b1" }),
      setColor({ tileId: "a1", color: "booking5" }),
      setColor({ tileId: "b1", color: "booking6" }),
      addColorizedBookings([original]),
    );

    expect(state.data.a1).toMatchObject({ roomId: 1, color: "booking1" });
    expect(Object.keys(state.roomChanges)).toEqual(["b1"]);
    expect(Object.keys(state.colorChanges)).toEqual(["b"]);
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
    const state = run(changed, apiAction("postAssignments", "fulfilled"), undoChanges());

    expect(state.data.a1).toMatchObject({ roomId: 2, color: "booking8" });
    expect(state.roomChanges).toEqual({});
    expect(state.colorChanges).toEqual({});
  });

  it("keeps the changes to save when saving fails", () => {
    const changed = run(withBookings(booking("a", [{ id: "a1", roomId: 1 }])), unassign({ tileId: "a1" }));
    expect(run(changed, apiAction("postAssignments", "pending"), apiAction("postAssignments", "rejected"))).toEqual(changed);
  });
});
