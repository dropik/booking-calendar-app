import { createSlice, Draft, PayloadAction } from "@reduxjs/toolkit";

import { Utils } from "../utils";
import { api, AssignmentsRequest, Booking } from "../api";

export type TileColor = "booking1" | "booking2" | "booking3" | "booking4" | "booking5" | "booking6" | "booking7" | "booking8";

export type TileData = {
  id: string,
  bookingId: string,
  name: string,
  from: string,
  nights: number,
  roomType: string,
  persons: number,
  color: TileColor,
  roomId?: number,
  rateId: string,
  deposit: number,
  depositConfirmed: boolean,
  isBankTransfer: boolean,
};

export type RoomChanges = {
  [key: string]: {
    originalRoom?: number,
    newRoom?: number
  }
};

export type ColorChanges = {
  [key: string]: {
    originalColor: TileColor,
    newColor: TileColor
  }
};

export type State = {
  status: "idle" | "loading" | "failed",
  data: {
    [key: string]: TileData
  },
  assignedMap: {
    [key: number]: {
      [key: string]: string | undefined
    }
  },
  unassignedMap: {
    [key: string]: {
      [key: string]: string
    }
  },
  bookingsMap: {
    [key: string]: string[]
  },
  roomChanges: RoomChanges,
  colorChanges: ColorChanges,
  grabbedTile?: string,
  /** Names of the bookings whose unsaved changes did not fit any more when the bookings were loaded again. */
  droppedChanges?: string[],
};

export type ColoredBooking = Required<Booking<number>>;

const initialState: State = {
  status: "idle",
  data: { },
  assignedMap: { },
  unassignedMap: { },
  bookingsMap: { },
  roomChanges: { },
  colorChanges: { },
};

export const tilesSlice = createSlice({
  name: "tiles",
  initialState: initialState,
  reducers: {
    move: (state, action: PayloadAction<{ newY: number }>) => {
      tryMoveTile(state, action);
      if (state.grabbedTile) {
        checkRoomReturnedToOriginal(state, state.grabbedTile);
      }
    },
    grab: (state, action: PayloadAction<{ tileId: string, mouseY: number }>) => {
      state.grabbedTile = action.payload.tileId;
      offerRooms(state, action.payload.tileId);
    },
    drop: (state, action: PayloadAction<{ tileId: string }>) => {
      state.grabbedTile = undefined;
      withdrawOffers(state, action.payload.tileId);
    },
    unassign: (state, action: PayloadAction<{ tileId: string }>) => {
      tryRemoveAssignment(state, action.payload.tileId);
      checkRoomReturnedToOriginal(state, action.payload.tileId);
    },
    tryUnassignGrabbed: (state) => {
      if (state.grabbedTile) {
        tryRemoveAssignment(state, state.grabbedTile);
        checkRoomReturnedToOriginal(state, state.grabbedTile);
      }
    },
    undoChanges: (state) => {
      undoAllChanges(state);
    },
    setColor: (state, action: PayloadAction<{ tileId: string, color: TileColor }>) => {
      const bookingId = state.data[action.payload.tileId].bookingId;

      if (!state.colorChanges[bookingId]) {
        state.colorChanges[bookingId] = {
          originalColor: state.data[action.payload.tileId].color,
          newColor: action.payload.color
        };
      } else {
        state.colorChanges[bookingId].newColor = action.payload.color;
      }

      state.bookingsMap[bookingId].forEach((tileId) => {
        state.data[tileId].color = action.payload.color;
      });

      if (state.colorChanges[bookingId].originalColor === state.colorChanges[bookingId].newColor) {
        delete state.colorChanges[bookingId];
      }
    },
    addColorizedBookings: (state, action: PayloadAction<ColoredBooking[]>) => {
      addBookingsToState(state, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(api.endpoints.getBookings.matchPending, (state) => {
        state.status = "loading";
      })
      .addMatcher(api.endpoints.getBookings.matchFulfilled, (state) => {
        state.status = "idle";
      })
      .addMatcher(api.endpoints.getBookings.matchRejected, (state) => {
        state.status = "failed";
      })
      .addMatcher(api.endpoints.getCurrentUser.matchFulfilled, (state, { payload }) => {
        payload.floors.forEach((floor) => {
          floor.rooms.forEach((room) => {
            if (!state.assignedMap[room.id]) {
              state.assignedMap[room.id] = { };
            }
          });
        });
      })
      .addMatcher(api.endpoints.postRoom.matchFulfilled, (state, { payload }) => {
        if (!state.assignedMap[payload.id]) {
          state.assignedMap[payload.id] = { };
        }
      })
      .addMatcher(api.endpoints.postAssignments.matchFulfilled, (state, { meta }) => {
        markAsSaved(state, meta.arg.originalArgs);
      });
  }
});

export const {
  move,
  grab,
  drop,
  unassign,
  tryUnassignGrabbed,
  undoChanges,
  setColor,
  addColorizedBookings,
} = tilesSlice.actions;

export default tilesSlice.reducer;

/** Takes the bookings as they are on the server, and puts the changes that are not saved yet back on top of them. */
function addBookingsToState(state: Draft<State>, bookings: ColoredBooking[]): void {
  const grabbedTile = state.grabbedTile;
  if (grabbedTile) {
    withdrawOffers(state, grabbedTile);
  }

  const { roomChanges, colorChanges } = state;
  const names = {
    tiles: Object.fromEntries(Object.keys(roomChanges).map((tileId) => [tileId, state.data[tileId].name])),
    bookings: Object.fromEntries(Object.keys(colorChanges).map((id) => [id, state.data[state.bookingsMap[id][0]].name])),
  };
  undoAllChanges(state);

  // all the old ones go first: a room that one of them leaves can already belong to another
  for (const booking of bookings) {
    removeBooking(state, booking.id);
  }
  for (const booking of bookings) {
    if (booking.status !== "cancelled") {
      addBooking(state, booking);
    }
  }

  const dropped = [
    ...reapplyRoomChanges(state, roomChanges).map((tileId) => names.tiles[tileId]),
    ...reapplyColorChanges(state, colorChanges).map((bookingId) => names.bookings[bookingId]),
  ];
  state.droppedChanges = dropped.length > 0 ? Array.from(new Set(dropped)) : undefined;

  if (grabbedTile) {
    if (state.data[grabbedTile]) {
      offerRooms(state, grabbedTile);
    } else {
      state.grabbedTile = undefined;
    }
  }
}

function removeBooking(state: Draft<State>, bookingId: string): void {
  for (const tileId of state.bookingsMap[bookingId] ?? []) {
    takeTile(state, tileId);
    delete state.data[tileId];
  }
  delete state.bookingsMap[bookingId];
}

function addBooking(state: Draft<State>, booking: ColoredBooking): void {
  state.bookingsMap[booking.id] = [];
  for (const tile of booking.tiles) {
    const newTile: TileData = {
      id: tile.id,
      bookingId: booking.id,
      name: booking.name,
      from: tile.from,
      nights: tile.nights,
      roomType: tile.roomType,
      persons: tile.persons,
      color: booking.color,
      roomId: tile.roomId,
      rateId: tile.rateId,
      deposit: booking.deposit,
      depositConfirmed: booking.depositConfirmed,
      isBankTransfer: booking.isBankTransfer,
    };

    state.data[newTile.id] = newTile;
    state.bookingsMap[booking.id].push(newTile.id);
    if (newTile.roomId !== undefined) {
      state.assignedMap[newTile.roomId] ??= { };
    }
    putTile(state, newTile.id, newTile.roomId);
  }
}

/** Puts the changes back that still fit, and returns the tiles of the others. */
function reapplyRoomChanges(state: Draft<State>, changes: RoomChanges): string[] {
  const dropped: string[] = [];
  let fitting: string[] = [];
  for (const [tileId, { originalRoom, newRoom }] of Object.entries(changes)) {
    const tile = state.data[tileId];
    if (!tile || (tile.roomId !== originalRoom && tile.roomId !== newRoom)) {
      // cancelled, with other dates, or moved by someone else
      dropped.push(tileId);
    } else if (tile.roomId !== newRoom) {
      fitting.push(tileId);
    }
  }

  // The tiles leave their rooms together, so that they can take the rooms of each other.
  // One that finds its new room taken stays where it was, where it can be in the way of another one.
  for (const tileId of fitting) {
    takeTile(state, tileId);
  }
  let taken: string | undefined;
  do {
    taken = fitting.find((tileId) => {
      const newRoom = changes[tileId].newRoom;
      return newRoom !== undefined && checkHasCollision(state, tileId, newRoom);
    });
    if (taken !== undefined) {
      putTile(state, taken, changes[taken].originalRoom);
      dropped.push(taken);
      fitting = fitting.filter((tileId) => tileId !== taken);
    }
  } while (taken !== undefined);

  for (const tileId of fitting) {
    const { originalRoom, newRoom } = changes[tileId];
    putTile(state, tileId, newRoom);
    state.data[tileId].roomId = newRoom;
    state.roomChanges[tileId] = { originalRoom, newRoom };
  }

  return dropped;
}

/** Puts a tile in a room for its whole stay, or among the not assigned. */
function putTile(state: Draft<State>, tileId: string, roomId: number | undefined): void {
  for (const x of getNights(state.data[tileId])) {
    if (roomId !== undefined) {
      state.assignedMap[roomId][x] = tileId;
    } else {
      state.unassignedMap[x] ??= { };
      state.unassignedMap[x][tileId] = tileId;
    }
  }
}

function takeTile(state: Draft<State>, tileId: string): void {
  const tile = state.data[tileId];
  for (const x of getNights(tile)) {
    if (tile.roomId === undefined) {
      delete state.unassignedMap[x][tileId];
    } else if (state.assignedMap[tile.roomId][x] === tileId) {
      state.assignedMap[tile.roomId][x] = undefined;
    }
  }
}

/** Puts the changes back that still fit, and returns the bookings of the others. */
function reapplyColorChanges(state: Draft<State>, changes: ColorChanges): string[] {
  const dropped: string[] = [];
  for (const [bookingId, { originalColor, newColor }] of Object.entries(changes)) {
    const color = getColor(state, bookingId);
    if (color === originalColor) {
      state.bookingsMap[bookingId].forEach((tileId) => {
        state.data[tileId].color = newColor;
      });
      state.colorChanges[bookingId] = { originalColor, newColor };
    } else if (color !== newColor) {
      dropped.push(bookingId);
    }
  }
  return dropped;
}

/** Only what was sent is saved. What was changed again in the meantime is a change from the saved state. */
function markAsSaved(state: Draft<State>, { colors, rooms }: AssignmentsRequest): void {
  for (const [tileId, room] of Object.entries(rooms)) {
    const savedRoom = room ?? undefined;
    const tile = state.data[tileId];
    if (!tile || tile.roomId === savedRoom) {
      delete state.roomChanges[tileId];
    } else {
      state.roomChanges[tileId] = { originalRoom: savedRoom, newRoom: tile.roomId };
    }
  }
  for (const [bookingId, savedColor] of Object.entries(colors)) {
    const color = getColor(state, bookingId);
    if (!color || color === savedColor) {
      delete state.colorChanges[bookingId];
    } else {
      state.colorChanges[bookingId] = { originalColor: savedColor, newColor: color };
    }
  }
}

/** All the tiles of a booking have the same colour. */
function getColor(state: Draft<State>, bookingId: string): TileColor | undefined {
  const tileId = state.bookingsMap[bookingId]?.[0];
  return tileId === undefined ? undefined : state.data[tileId].color;
}

function getNights(tile: TileData): string[] {
  return Array.from({ length: tile.nights }, (_, night) => Utils.getDateShift(tile.from, night));
}

/** Marks the rooms that are free for the whole stay of a tile. */
function offerRooms(state: Draft<State>, tileId: string): void {
  const tile = state.data[tileId];
  for (const roomId in state.assignedMap) {
    let revert = false;
    const dateCounter = new Date(tile.from);
    for (let i = 0; i < tile.nights; i++) {
      const x = Utils.dateToString(dateCounter);
      dateCounter.setDate(dateCounter.getDate() + 1);
      if (!state.assignedMap[roomId][x]) {
        state.assignedMap[roomId][x] = "dropzone";
      } else {
        revert = true;
        dateCounter.setDate(dateCounter.getDate() - 2);
        break;
      }
    }

    if (revert) {
      let x = Utils.dateToString(dateCounter);
      while (Utils.daysBetweenDates(tile.from, x) >= 0) {
        state.assignedMap[roomId][x] = undefined;
        dateCounter.setDate(dateCounter.getDate() - 1);
        x = Utils.dateToString(dateCounter);
      }
    }
  }
}

function withdrawOffers(state: Draft<State>, tileId: string): void {
  const tile = state.data[tileId];
  if (!tile) return;

  for (const roomId in state.assignedMap) {
    if (state.assignedMap[roomId][tile.from] === "dropzone") {
      const dateCounter = new Date(tile.from);
      for (let i = 0; i < tile.nights; i++) {
        const x = Utils.dateToString(dateCounter);
        dateCounter.setDate(dateCounter.getDate() + 1);
        state.assignedMap[roomId][x] = undefined;
      }
    }
  }
}

function tryMoveTile(
  state: Draft<State>,
  action: PayloadAction<{ newY: number }>
): void {
  if (!state.grabbedTile) {
    return;
  }

  const tileId = state.grabbedTile;
  const prevY = state.data[tileId].roomId;
  const newY = action.payload.newY;

  if (newY !== prevY) {
    if (state.assignedMap[newY] === undefined) {
      state.assignedMap[newY] = { };
      moveOrAssignTile(state, tileId, prevY, newY);
    } else if (!checkHasCollision(state, tileId, newY)) {
      moveOrAssignTile(state, tileId, prevY, newY);
    }
  }
}

function tryRemoveAssignment(state: Draft<State>, tileId: string): void {
  const tileData = state.data[tileId];
  const roomId = tileData.roomId;
  if (roomId !== undefined) {
    const dateCounter = new Date(tileData.from);
    for (let i = 0; i < tileData.nights; i++) {
      const x = Utils.dateToString(dateCounter);
      state.assignedMap[roomId][x] = undefined;
      if (state.unassignedMap[x] === undefined) {
        state.unassignedMap[x] = { };
      }
      state.unassignedMap[x][tileId] = tileId;
      dateCounter.setDate(dateCounter.getDate() + 1);
    }

    saveRoomChange(state, tileId, tileData.roomId, undefined);
    tileData.roomId = undefined;
  }
}

function undoAllChanges(state: Draft<State>): void {
  unassignChangedTiles(state);
  reassignTiles(state);
  reassignColors(state);
}

function unassignChangedTiles(state: Draft<State>): void {
  for (const tileId of Object.keys(state.roomChanges)) {
    const tileData = state.data[tileId];
    const newRoom = state.roomChanges[tileId].newRoom;

    if (newRoom !== undefined) {
      state.data[tileId].roomId = undefined;
      const dateCounter = new Date(tileData.from);
      for (let i = 0; i < tileData.nights; i++) {
        const x = Utils.dateToString(dateCounter);
        state.assignedMap[newRoom][x] = undefined;
        if (!state.unassignedMap[x]) {
          state.unassignedMap[x] = { };
        }
        state.unassignedMap[x][tileId] = tileId;
        dateCounter.setDate(dateCounter.getDate() + 1);
      }
    }
  }
}

function reassignTiles(state: Draft<State>): void {
  for (const tileId of Object.keys(state.roomChanges)) {
    const tileData = state.data[tileId];
    const originalRoom = state.roomChanges[tileId].originalRoom;

    if (originalRoom !== undefined) {
      state.data[tileId].roomId = originalRoom;
      const dateCounter = new Date(tileData.from);
      for (let i = 0; i < tileData.nights; i++) {
        const x = Utils.dateToString(dateCounter);
        if (!state.assignedMap[originalRoom]) {
          state.assignedMap[originalRoom] = { };
        }
        state.assignedMap[originalRoom][x] = tileId;
        delete state.unassignedMap[x][tileId];
        dateCounter.setDate(dateCounter.getDate() + 1);
      }
    }
  }
  state.roomChanges = { };
}

function reassignColors(state: Draft<State>): void {
  for (const bookingId of Object.keys(state.colorChanges)) {
    const tileIds = state.bookingsMap[bookingId];
    const change = state.colorChanges[bookingId];
    for (const tileId of tileIds) {
      state.data[tileId].color = change.originalColor;
    }
  }
  state.colorChanges = { };
}

function checkRoomReturnedToOriginal(state: Draft<State>, tileId: string): void {
  if (state.roomChanges[tileId] && (state.roomChanges[tileId].originalRoom === state.roomChanges[tileId].newRoom)) {
    delete state.roomChanges[tileId];
  }
}

function moveOrAssignTile(state: Draft<State>, tileId: string, prevY: number | undefined, newY: number): void {
  if (prevY !== undefined) {
    moveTile(state, tileId, prevY, newY);
  } else {
    assignTile(state, tileId, newY);
  }
}

function moveTile(
  state: Draft<State>,
  tileId: string,
  prevY: number,
  newY: number
): void {
  const tileData = state.data[tileId];
  const dateCounter = new Date(tileData.from);
  for (let i = 0; i < tileData.nights; i++) {
    const x = Utils.dateToString(dateCounter);
    state.assignedMap[newY][x] = tileId;
    state.assignedMap[prevY][x] = undefined;
    dateCounter.setDate(dateCounter.getDate() + 1);
  }

  saveRoomChange(state, tileId, state.data[tileId].roomId, newY);
  state.data[tileId].roomId = newY;
}

function checkHasCollision(
  state: Draft<State>,
  tileId: string,
  newY: number
): boolean {
  const tileData = state.data[tileId];
  const dateCounter = new Date(tileData.from);
  for (let i = 0; i < tileData.nights; i++) {
    const x = Utils.dateToString(dateCounter);
    if ((state.assignedMap[newY][x] !== undefined) && (state.assignedMap[newY][x] !== "dropzone")) {
      return true;
    }
    dateCounter.setDate(dateCounter.getDate() + 1);
  }

  return false;
}

function assignTile(state: Draft<State>, tileId: string, newY: number): void {
  const tileData = state.data[tileId];
  const dateCounter = new Date(tileData.from);
  for (let i = 0; i < tileData.nights; i++) {
    const x = Utils.dateToString(dateCounter);
    state.assignedMap[newY][x] = tileId;
    delete state.unassignedMap[x][tileId];
    dateCounter.setDate(dateCounter.getDate() + 1);
  }

  saveRoomChange(state, tileId, state.data[tileId].roomId, newY);
  state.data[tileId].roomId = newY;
}

function saveRoomChange(state: Draft<State>, tileId: string, prevY: number | undefined, newY: number | undefined): void {
  if (!state.roomChanges[tileId]) {
    state.roomChanges[tileId] = {
      originalRoom: prevY
    };
  }
  state.roomChanges[tileId].newRoom = newY;
}
