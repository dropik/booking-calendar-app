import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { findIconButton, hold, iconButton, italianDate, startApp } from "./app";

describe("search of guests", () => {
  it("searches nothing until a name is given", async () => {
    const { api } = await startApp("/app/clients");
    await findIconButton("AccountCircleOutlined");
    expect(api.callsTo("GET", "clients/by-query")).toEqual([]);
    expect(screen.getByTestId("SearchOutlinedIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("CancelIcon")).not.toBeInTheDocument();
  });

  it("finds guests of the last half year and shows their booking", async () => {
    const { user, api, path, store } = await startApp("/app/clients");
    await user.type(screen.getByPlaceholderText("Cerca cliente"), "nicol");

    expect(await screen.findByText("Nicolò D'Angelo")).toBeInTheDocument();
    expect(screen.getByText("Francia")).toBeInTheDocument();
    expect(api.callsTo("GET", "clients/by-query").pop()?.path).toBe("clients/by-query?query=nicol&from=2026-09-11&to=2027-03-10");

    expect(screen.queryByText("Prenotazione")).not.toBeInTheDocument();
    await user.click(iconButton("ExpandMoreOutlined"));
    expect(await screen.findByText("Luca D'Angelo")).toBeInTheDocument();
    expect(screen.getByText(`${italianDate("2027-03-14")} - ${italianDate("2027-03-16")}`)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mostra prenotazione" }));

    expect(path()).toBe("/app/bookings/2027-03-14/3");
    expect(store.getState().bookingsForm).toEqual({ from: "2027-03-14", to: "2027-03-16", name: "Luca D&#39;Angelo" });
  });

  it("shows empty cards until the guests arrive", async () => {
    const { user } = await startApp("/app/clients");
    hold("clients/by-query");
    // those of the user menu
    await waitFor(() => expect(document.querySelector(".MuiSkeleton-root")).toBeNull());
    await user.type(screen.getByPlaceholderText("Cerca cliente"), "m");
    await waitFor(() => expect(document.querySelector(".MuiSkeleton-root")).not.toBeNull());
    expect(screen.queryByTestId("SearchOutlinedIcon")).not.toBeInTheDocument();
  });

  it("shows where a guest was born", async () => {
    const { user } = await startApp("/app/clients");
    await user.type(screen.getByPlaceholderText("Cerca cliente"), "mario");
    // the guests found for the first letters can still be there for a moment
    await waitFor(() => expect(screen.getByText("Forlì (FC) - Italia")).toBeInTheDocument());
    expect(screen.getByText("Mario Rossi")).toBeInTheDocument();
  });

  it("closes the details and clears the search", async () => {
    const { user } = await startApp("/app/clients");
    const search = screen.getByPlaceholderText("Cerca cliente");
    await user.type(search, "mario");
    await user.click(await findIconButton("ExpandMoreOutlined"));
    expect(await screen.findByText("Prenotazione")).toBeInTheDocument();
    await user.click(iconButton("ExpandLessOutlined"));
    await waitFor(() => expect(screen.queryByText("Prenotazione")).not.toBeInTheDocument());

    await user.click(iconButton("Cancel"));
    expect(search).toHaveValue("");
    expect(screen.queryByText("Mario Rossi")).not.toBeInTheDocument();
  });
});
