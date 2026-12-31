import { useEffect, useId, useMemo, useSyncExternalStore } from "react";
import { useDispatch, TypedUseSelectorHook, useSelector } from "react-redux";

import { Utils } from "../utils";
import { AppDispatch, RootState } from "./store";
import { addUnsaved, removeUnsaved } from "./editsSlice";
import { Floors } from "./floorsSlice";

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

export function useDates(useOneDayBefore = false): string[] {
  const dateCounter = new Date(useAppSelector(state => state.table.leftmostDate));
  if (useOneDayBefore) {
    dateCounter.setDate(dateCounter.getDate() - 1);
  }
  const columns = useAppSelector(state => state.table.columns);
  const dates: string[] = [];

  for (let i = useOneDayBefore ? -1 : 0; i < columns; i++) {
    dates.push(Utils.dateToString(dateCounter));
    dateCounter.setDate(dateCounter.getDate() + 1);
  }

  return dates;
}

export function useFloorRoomIds(floorId: number): number[] {
  const rooms = useAppSelector(state => state.rooms.data);
  return useMemo(() => {
    const result: number[] = [];
    for (const roomId in rooms) {
      if (rooms[roomId].floorId === floorId) {
        result.push(Number.parseInt(roomId));
      }
    }
    return result;
  }, [rooms, floorId]);
}

export function useRightmostDate(): string {
  return useAppSelector((state) => Utils.getDateShift(state.table.leftmostDate, state.table.columns - 1));
}

export const useLeftmostDate: () => string =
  () => useAppSelector(state => state.table.leftmostDate);

export const useColumns: () => number =
  () => useAppSelector(state => state.table.columns);

export const useFloors: () => Floors =
  () => useAppSelector(state => state.floors.data);

/** Tells whether a part of the page has changes that would be lost with it, until that part is gone. */
export function useUnsavedChanges(hasChanges: boolean): void {
  const id = useId();
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!hasChanges) {
      return;
    }
    dispatch(addUnsaved(id));
    return () => {
      dispatch(removeUnsaved(id));
    };
  }, [dispatch, hasChanges, id]);
}

function onFocusChange(callback: () => void): () => void {
  window.addEventListener("focus", callback);
  window.addEventListener("blur", callback);
  return () => {
    window.removeEventListener("focus", callback);
    window.removeEventListener("blur", callback);
  };
}

/** False also when the page is visible behind another window, unlike what Redux Toolkit considers unfocused. */
export const useWindowFocus: () => boolean =
  () => useSyncExternalStore(onFocusChange, () => document.hasFocus());
