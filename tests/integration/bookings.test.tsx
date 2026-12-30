import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { disabledDays, enterDate, hold, italianDate, refuse, startApp } from "./app";

describe("search of bookings", () => {
  it("shows the bookings of today and tomorrow", async () => {
    const { api } = await startApp("/app/bookings");

    expect(await screen.findByText("Mario Rossi")).toBeInTheDocument();
    expect(screen.getByText("MR")).toBeInTheDocument();
    expect(screen.getByText("Giulia Bianchi")).toBeInTheDocument();
    expect(screen.queryByText("Anna Verdi")).not.toBeInTheDocument();
    expect(api.callsTo("GET", "bookings/by-name").map(({ path }) => path))
      .toEqual(["bookings/by-name?name=&from=2027-03-10&to=2027-03-11"]);
    expect(api.callsTo("POST", "assignments")).toEqual([]);
  });

  it("searches by period and name", async () => {
    const { user } = await startApp("/app/bookings");
    await screen.findByText("Mario Rossi");

    await enterDate(user, screen.getByLabelText("Al"), "2027-04-10");
    expect(await screen.findByText("Anna Verdi")).toBeInTheDocument();
    await enterDate(user, screen.getByLabelText("Dal"), "2027-03-12");
    await user.type(screen.getByLabelText("Nome"), "esposito");

    expect(await screen.findByText("Famiglia Esposito")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Anna Verdi")).not.toBeInTheDocument());
    expect(screen.getByText("2 stanze")).toBeInTheDocument();
  });

  it("refuses a period that ends before it starts", async () => {
    const { user } = await startApp("/app/bookings");
    await screen.findByText("Mario Rossi");
    await enterDate(user, screen.getByLabelText("Al"), "2027-03-09");
    expect(await screen.findAllByText("Periodo non valido")).not.toHaveLength(0);

    await enterDate(user, screen.getByLabelText("Al"), "2027-03-10");
    await waitFor(() => expect(screen.queryByText("Periodo non valido")).not.toBeInTheDocument());
  });

  it("does not offer days that would end the period before it starts", async () => {
    const { user } = await startApp("/app/bookings");
    expect(await disabledDays(user, await screen.findByLabelText("Al"), [8, 9, 10, 11, 12])).toEqual([8, 9]);
    expect(await disabledDays(user, screen.getByLabelText("Dal"), [9, 10, 11, 12, 13])).toEqual([12, 13]);
  });

  it("saves no colours for a period that is not valid", async () => {
    // refused, so that the booking still has no colour the next time
    const { user, api } = await startApp("/app/bookings", { prepare: ({ data }) => data.bookings.forEach(booking => { booking.color = undefined; }) });
    const saved = refuse("assignments");
    await screen.findByText("Mario Rossi");
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const before = saved.length;

    await enterDate(user, screen.getByLabelText("Al"), "2027-03-09");
    await screen.findAllByText("Periodo non valido");
    await waitFor(() => expect(api.callsTo("GET", "bookings/by-name").pop()?.path).toContain("to=2027-03-09"));
    await screen.findByText("Giulia Bianchi");
    expect(saved).toHaveLength(before);

    await enterDate(user, screen.getByLabelText("Al"), "2027-03-13");
    await waitFor(() => expect(saved.length).toBeGreaterThan(before));
  });

  it("writes one room and one-word names", async () => {
    await startApp("/app/bookings", { prepare: ({ data }) => { data.bookings.splice(1); data.bookings[0].name = "rossi"; } });
    expect(await screen.findByText("rossi")).toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
    expect(screen.getByText("1 stanza")).toBeInTheDocument();
  });

  it("chooses a colour for new bookings and saves it at once", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.3);
    const { api } = await startApp("/app/bookings", { prepare: ({ data }) => { data.bookings[0].color = undefined; } });
    await waitFor(() => expect(api.callsTo("POST", "assignments").map(({ body }) => body))
      .toEqual([{ colors: { 1: "booking3" }, rooms: {} }]));
  });

  it("shows the stays of a booking", async () => {
    const { user, path, api } = await startApp("/app/bookings");
    await enterDate(user, screen.getByLabelText("Al"), "2027-04-10");
    await user.click(await screen.findByText("Famiglia Esposito"));

    expect(path()).toBe("/app/bookings/2027-03-12/5");
    expect(await screen.findByText("Gennaro Esposito")).toBeInTheDocument();
    expect(screen.getByText("Assunta Esposito")).toBeInTheDocument();
    expect(screen.getByText("Camera 202")).toBeInTheDocument();
    expect(screen.getByText("4 persone")).toBeInTheDocument();
    expect(screen.getByText("3 persone")).toBeInTheDocument();
    const { from, to } = api.data.bookings.find(({ id }) => id === "5")!;
    // in the list, above the stays and in both of them
    expect(screen.getAllByText(`${italianDate(from)} - ${italianDate(to)}`)).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "Mostra prenotazione" })).not.toBeInTheDocument();
    expect(api.callsTo("GET", "bookings/5").map(call => call.path)).toEqual(["bookings/5?from=2027-03-12"]);
    expect(api.callsTo("GET", "clients/by-tile")).toEqual([]);
  });

  it("shows an empty booking until it arrives", async () => {
    await startApp("/app/bookings/2027-03-12/5");
    hold("bookings/5");
    await screen.findByText("Mario Rossi");
    expect(document.querySelectorAll(".MuiSkeleton-root").length).toBeGreaterThan(2);
    expect(screen.queryByText(/Invalid Date|undefined/)).not.toBeInTheDocument();
  });
});
