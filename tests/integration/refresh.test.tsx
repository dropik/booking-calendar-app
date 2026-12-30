import { fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NOW } from "../fake-api";
import { findTile, queryTile, startApp } from "./app";

describe("bookings are asked again", () => {
  // in one test: Redux Toolkit listens only for the first store that is created
  it("when the window gets the focus and when the connection is back", async () => {
    const { api } = await startApp("/app/table");
    await findTile("Mario Rossi");
    api.data.bookings[0].name = "Bruno Gialli";

    fireEvent(window, new Event("focus"));

    expect(await findTile("Bruno Gialli")).toBeInTheDocument();
    expect(queryTile("Mario Rossi")).not.toBeInTheDocument();

    api.data.bookings[0].name = "Dario Blu";
    fireEvent(window, new Event("online"));
    expect(await findTile("Dario Blu")).toBeInTheDocument();
  });

  it.each([
    ["every three minutes while the window has the focus", true, 2],
    ["not while another window has it", false, 1],
  ])("%s", async (_, focused, requests) => {
    vi.spyOn(document, "hasFocus").mockReturnValue(focused);
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(NOW) });
    const { api } = await startApp("/app/table");
    await findTile("Mario Rossi");
    expect(api.callsTo("GET", "bookings")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(170_000);
    expect(api.callsTo("GET", "bookings")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(20_000);
    await waitFor(() => expect(api.callsTo("GET", "bookings")).toHaveLength(requests));
  });
});
