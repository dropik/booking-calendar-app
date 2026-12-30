import { fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NOW } from "../fake-api";
import { findTile, queryTile, startApp } from "./app";

// RTK Query listens to the window only for the first store of a process: the focus has to be tested first, in this file
describe("bookings are asked again", () => {
  it("when the window gets the focus", async () => {
    const { api } = await startApp("/app/table");
    await findTile("Mario Rossi");
    api.data.bookings[0].name = "Bruno Gialli";

    fireEvent(window, new Event("focus"));

    expect(await findTile("Bruno Gialli")).toBeInTheDocument();
    expect(queryTile("Mario Rossi")).not.toBeInTheDocument();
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
