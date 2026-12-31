import { useEffect } from "react";
import { useStore } from "react-redux";

import { useAppDispatch, useAppSelector, useWindowFocus } from "../../redux/hooks";

import { ColorAssignments, api } from "../../api";
import { ColoredBooking, TileColor, addColorizedBookings } from "../../redux/tilesSlice";
import { show as showSnackbarMessage } from "../../redux/snackbarMessageSlice";
import { RootState } from "../../redux/store";
import { Utils } from "../../utils";

export default function FetchTiles(): null {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const args = useAppSelector((state) => state.table.lastFetchPeriod);
  const isWindowFocused = useWindowFocus();
  const query = api.endpoints.getBookings.useQuery(
    args,
    {
      pollingInterval: isWindowFocused ? 180000 : undefined,
      refetchOnMountOrArgChange: true,
      refetchOnFocus: true,
      refetchOnReconnect: true
    });
  const [postAssignments] = api.endpoints.postAssignments.useMutation();

  useEffect(() => {
    const bookings = query.data;
    if (!bookings) return;

    const coloredBookings: ColoredBooking[] = [];

    const assignments: ColorAssignments = { };

    for (const booking of bookings) {
      if (!booking.color) {
        const newColor = `booking${Math.floor((Math.random() * 7)) + 1}` as TileColor;
        assignments[booking.id] = newColor;
        coloredBookings.push({ color: newColor, ...booking });
      } else {
        coloredBookings.push({ color: booking.color, ...booking });
      }
    }

    dispatch(addColorizedBookings(coloredBookings));

    const { droppedChanges } = store.getState().tiles;
    if (droppedChanges) {
      dispatch(showSnackbarMessage({ type: "error", message: getDroppedMessage(droppedChanges) }));
    }

    if (Object.keys(assignments).length > 0) {
      postAssignments({
        colors: assignments,
        rooms: { },
      });
    }
  }, [postAssignments, query.data, dispatch, store]);

  return null;
}

/** The message has one line, so it names only the first two. */
function getDroppedMessage(names: string[]): string {
  let others = "";
  if (names.length === 3) {
    others = " e un'altra";
  } else if (names.length > 3) {
    others = ` e altre ${names.length - 2}`;
  }
  return `Modifiche non salvate annullate, i dati sono cambiati nel frattempo: ${Utils.evaluateEntitiesInString(names.slice(0, 2).join(", "))}${others}`;
}
