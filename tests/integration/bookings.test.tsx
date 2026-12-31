import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { delay, http, url } from "../fake-api";
import { chooseDay, disabledDays, enterDate, hold, italianDate, refuse, startApp, writeDate } from "./app";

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

  it.each([["Rossi", "R"], [" mario  de rossi", "MD"]])("shows the first letters of '%s'", async (name, initials) => {
    await startApp("/app/bookings", { prepare: ({ data }) => { data.bookings.find(booking => booking.name === "Mario Rossi")!.name = name; } });
    expect(await screen.findByText(initials)).toBeInTheDocument();
  });

  it("searches by period and name", async () => {
    const { user, api } = await startApp("/app/bookings");
    await screen.findByText("Mario Rossi");

    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-04-10");
    expect(await screen.findByText("Anna Verdi")).toBeInTheDocument();
    await enterDate(user, screen.getByRole("group", { name: "Dal" }), "2027-03-12");
    await user.type(screen.getByLabelText("Nome"), "esposito");

    expect(await screen.findByText("Famiglia Esposito")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Anna Verdi")).not.toBeInTheDocument());
    expect(screen.getByText("2 stanze")).toBeInTheDocument();
    expect(api.callsTo("GET", "bookings/by-name").pop()?.path)
      .toBe("bookings/by-name?name=esposito&from=2027-03-12&to=2027-04-10");
  });

  it("refuses a period that ends before it starts", async () => {
    const { user } = await startApp("/app/bookings");
    await screen.findByText("Mario Rossi");
    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-09");
    // under both dates
    await waitFor(() => expect(screen.getAllByText("Periodo non valido")).toHaveLength(2));

    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-10");
    await waitFor(() => expect(screen.queryByText("Periodo non valido")).not.toBeInTheDocument());
  });

  it("does not offer days that would end the period before it starts", async () => {
    const { user } = await startApp("/app/bookings");
    expect(await disabledDays(user, await screen.findByRole("group", { name: "Al" }), [8, 9, 10, 11, 12])).toEqual([8, 9]);
    expect(await disabledDays(user, screen.getByRole("group", { name: "Dal" }), [9, 10, 11, 12, 13])).toEqual([12, 13]);
  });

  it("saves no colours for a period that is not valid", async () => {
    // refused, so that the booking still has no colour the next time
    const { user, api } = await startApp("/app/bookings", { prepare: ({ data }) => data.bookings.forEach(booking => { booking.color = undefined; }) });
    const saved = refuse("assignments");
    await screen.findByText("Mario Rossi");
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const before = saved.length;

    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-09");
    await screen.findAllByText("Periodo non valido");
    await waitFor(() => expect(api.callsTo("GET", "bookings/by-name").pop()?.path).toContain("to=2027-03-09"));
    await screen.findByText("Giulia Bianchi");
    expect(saved).toHaveLength(before);

    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-13");
    await waitFor(() => expect(saved.length).toBeGreaterThan(before));
  });

  it.each([
    ["Al", { day: 14, valid: "2027-03-15", wrong: "2027-03-09", corrected: "2027-03-16" }],
    ["Dal", { day: 9, valid: "2027-03-08", wrong: "2027-03-12", corrected: "2027-03-07" }],
  ])("saves colours only once the date in \"%s\" is complete", async (label, { day, valid, wrong, corrected }) => {
    // refused, so that the bookings still have no colour the next time
    const { user, api } = await startApp("/app/bookings", { prepare: ({ data }) => data.bookings.forEach(booking => { booking.color = undefined; }) });
    const saved = refuse("assignments");
    await waitFor(() => expect(saved).toHaveLength(1));
    const field = screen.getByRole("group", { name: label });
    const type = async (date: string) => {
      await writeDate(user, field, date);
      await waitFor(() => expect(api.callsTo("GET", "bookings/by-name").pop()?.path).toContain(date));
      await screen.findByText("Giulia Bianchi");
      // enough for a request that should not be sent
      await delay(100);
    };

    const leave = () => user.click(screen.getByLabelText("Nome"));

    await chooseDay(user, field, day);
    await waitFor(() => expect(saved.length).toBeGreaterThan(1));
    await delay(100);

    saved.length = 0;
    await type(valid);
    expect(saved).toEqual([]);
    await leave();
    await waitFor(() => expect(saved).not.toEqual([]));
    await delay(100);

    saved.length = 0;
    await type(wrong);
    expect(saved).toEqual([]);
    await leave();
    await delay(100);
    expect(saved).toEqual([]);

    // the error goes away before the field is left
    await type(corrected);
    await waitFor(() => expect(saved).not.toEqual([]));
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
    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-04-10");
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
    expect(screen.queryByTestId("MoreVertOutlinedIcon")).not.toBeInTheDocument();
    expect(api.callsTo("GET", "bookings/5").map(call => call.path)).toEqual(["bookings/5?from=2027-03-12"]);
    expect(api.callsTo("GET", "clients/by-tile")).toEqual([]);
  });

  it("shows no old booking while another one is on its way", async () => {
    const { user, path } = await startApp("/app/bookings");
    await user.click(await screen.findByText("Giulia Bianchi"));
    expect(await screen.findByText("Camera 201")).toBeInTheDocument();
    expect(screen.getAllByText("Giulia Bianchi").length).toBeGreaterThan(1);
    hold("bookings/1");
    await user.click(screen.getByText("Mario Rossi"));
    expect(path()).toBe("/app/bookings/2027-03-10/1");
    expect(screen.queryByText("Camera 201")).not.toBeInTheDocument();
    // only in the list
    expect(screen.getAllByText("Giulia Bianchi")).toHaveLength(1);
    expect(document.querySelectorAll(".MuiSkeleton-root").length).toBeGreaterThan(2);
  });

  it("shows a booking opened by its address before the rooms are known", async () => {
    let sendRooms: () => void = () => undefined;
    const rooms = new Promise<void>(resolve => { sendRooms = resolve; });
    // the rooms come with the user. Without an answer of its own this only delays the one of the backend
    await startApp("/app/bookings/2027-03-10/1", { prepare: ({ handlers }) => handlers.unshift(http.get(url("users/current"), () => rooms)) });

    // in the list and in the details
    await waitFor(() => expect(screen.getAllByText("Mario Rossi").length).toBeGreaterThan(1));
    expect(screen.queryByText(/^Camera \d/)).not.toBeInTheDocument();

    sendRooms();
    expect(await screen.findByText("Camera 102")).toBeInTheDocument();
  });

  it("shows an empty booking until it arrives", async () => {
    await startApp("/app/bookings/2027-03-12/5");
    hold("bookings/5");
    await screen.findByText("Mario Rossi");
    expect(document.querySelectorAll(".MuiSkeleton-root").length).toBeGreaterThan(2);
    expect(screen.queryByText(/Invalid Date|undefined/)).not.toBeInTheDocument();
  });
});
