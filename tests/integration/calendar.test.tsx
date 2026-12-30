import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { http, HttpResponse, url, type FakeApi } from "../fake-api";
import { findIconButton, findMessage, findTile, iconButton, italianDate, queryTile, server, startApp } from "./app";

const periods = (api: FakeApi) => api.callsTo("GET", "bookings").map(({ path }) => path.split("?")[1]);
const saved = (api: FakeApi) => api.callsTo("POST", "assignments").map(({ body }) => body);

/** The places where the held tile can be dropped, from the first room to the last. */
function dropZones(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".MuiGrid-item *"))
    .filter(element => window.getComputedStyle(element).borderStyle.includes("dashed"));
}

function grab(tile: HTMLElement): void {
  fireEvent.mouseDown(tile, { button: 0 });
  fireEvent.mouseMove(tile);
}

function dropOn(target: HTMLElement): void {
  fireEvent.mouseUp(target, { button: 0 });
}

const notAssigned = () => screen.getByText("Non Assegnati");

describe("calendar", () => {
  it("shows floors, rooms and bookings from today on", async () => {
    const { api } = await startApp("/app/table");

    expect(await findTile("Mario Rossi")).toHaveTextContent("Mario Rossi - 2 persone");
    expect(await findTile("Maria Teresa Colonna")).toHaveTextContent("Maria Teresa Colonna - 1 persona");
    expect(await findTile("Luca D'Angelo")).toBeInTheDocument();
    expect(queryTile("Paolo Neri")).not.toBeInTheDocument();
    for (const text of ["Piano Terra", "Primo Piano", "101", "202", "Non Assegnati", "Mar - Apr 2027"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(periods(api)).toEqual(["from=2027-03-10&to=2027-04-08"]);
    expect(saved(api)).toEqual([]);
  });

  it("goes to the next and the previous period", async () => {
    const { user, api } = await startApp("/app/table");
    await findTile("Mario Rossi");

    await user.click(iconButton("ChevronRightOutlined"));
    expect(await screen.findByText("Apr - Mag 2027")).toBeInTheDocument();
    await waitFor(() => expect(queryTile("Mario Rossi")).not.toBeInTheDocument());

    await user.click(iconButton("ChevronLeftOutlined"));
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
    expect(periods(api)).toEqual(["from=2027-03-10&to=2027-04-08", "from=2027-04-09&to=2027-05-08", "from=2027-03-10&to=2027-04-08"]);
  });

  it("changes the number of days", async () => {
    const { user, api } = await startApp("/app/table");
    await findTile("Elena Ricci");

    await user.click(screen.getByRole("button", { name: "30 Giorni" }));
    await user.click(await screen.findByRole("option", { name: "15 Giorni" }));

    expect(await screen.findByText("Mar 2027")).toBeInTheDocument();
    await waitFor(() => expect(queryTile("Elena Ricci")).not.toBeInTheDocument());
    expect(periods(api)).toContain("from=2027-03-10&to=2027-03-24");
  });

  it.each([
    ["2027-12-20", "Dic 2027 - Gen 2028"],
    ["2027-05-01", "Mag 2027"],
    ["2027-06-15", "Giu - Lug 2027"],
  ])("names the period that starts on %s", async (date, title) => {
    const { store } = await startApp("/app/table");
    const { changeDate } = await import("../../src/redux/tableSlice");
    store.dispatch(changeDate({ date }));
    expect(await screen.findByText(title)).toBeInTheDocument();
  });

  it("goes to a date chosen in the calendar", async () => {
    const { user, api } = await startApp("/app/table");
    await findTile("Mario Rossi");

    await user.click(screen.getByRole("button", { name: "Mar - Apr 2027" }));
    await user.click(await screen.findByRole("gridcell", { name: "25" }));

    await waitFor(() => expect(periods(api)).toContain("from=2027-03-25&to=2027-04-23"));
    await waitFor(() => expect(screen.queryByRole("gridcell")).not.toBeInTheDocument());
  });

  it("shows the panoramic view and goes back", async () => {
    const { user } = await startApp("/app/table");
    await findTile("Mario Rossi");

    await user.click(iconButton("VisibilityOutlined"));
    expect(await screen.findByText("piano terra")).toBeInTheDocument();
    expect(queryTile("Mario Rossi")).not.toBeInTheDocument();

    await user.click(iconButton("ViewAgendaOutlined"));
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
  });

  it("closes a floor and opens it again", async () => {
    const { user } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    const header = screen.getByText("Piano Terra").parentElement as HTMLElement;

    await user.click(iconButton("ExpandLessOutlined", header));
    await waitFor(() => expect(tile).not.toBeVisible());
    await user.click(iconButton("ExpandMoreOutlined", header));
    await waitFor(() => expect(tile).toBeVisible());
  });

  it("stays empty and tells why when the bookings can not be loaded", async () => {
    const { user } = await startApp("/app/table");
    await findTile("Mario Rossi");
    server.use(http.get(url("bookings"), () => HttpResponse.json({ message: "Iperbooking non risponde" }, { status: 500 })));

    await user.click(iconButton("ChevronRightOutlined"));

    expect(await findMessage("Iperbooking non risponde")).toBeInTheDocument();
    expect(queryTile("Mario Rossi")).not.toBeInTheDocument();
  });

  it("chooses a colour for new bookings and saves it at once", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const { api, store } = await startApp("/app/table", { prepare: ({ data }) => {
      data.bookings[0].color = undefined;
      data.bookings[1].color = undefined;
    } });

    await waitFor(() => expect(saved(api)).toEqual([{ colors: { 1: "booking7", 2: "booking7" }, rooms: {} }]));
    expect(store.getState().tiles.data["1-1"].color).toBe("booking7");
    expect(store.getState().tiles.data["4-1"].color).toBe("booking4");
  });
});

describe("assigning rooms", () => {
  it("moves a tile to another room and saves it", async () => {
    const { user, api, store } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    expect(screen.queryByTestId("SaveIcon")).not.toBeInTheDocument();

    grab(tile);
    // rooms 103 and 101 are free from the 10th to the 12th, 201 and 202 are not
    await waitFor(() => expect(dropZones()).toHaveLength(2));
    dropOn(dropZones()[1]);

    await user.click(await findIconButton("Save"));

    expect(await findMessage("Modifiche salvate!")).toBeInTheDocument();
    expect(saved(api)).toEqual([{ colors: {}, rooms: { "1-1": 3 } }]);
    expect(store.getState().tiles.data["1-1"].roomId).toBe(3);
    expect(dropZones()).toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId("SaveIcon")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("Modifiche salvate!")).not.toBeInTheDocument(), { timeout: 5000 });
  });

  it("does not move a tile dropped outside of the free rooms", async () => {
    const { store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    await waitFor(() => expect(dropZones()).toHaveLength(2));

    dropOn(await findTile("Giulia Bianchi"));

    await waitFor(() => expect(dropZones()).toHaveLength(0));
    expect(store.getState().tiles.data["1-1"].roomId).toBe(2);
    expect(screen.queryByTestId("SaveIcon")).not.toBeInTheDocument();
  });

  it("does not grab a tile with the right button", async () => {
    const { store } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    fireEvent.mouseDown(tile, { button: 2 });
    fireEvent.mouseMove(tile);
    expect(store.getState().tiles.grabbedTile).toBeUndefined();
  });

  it("does not grab a tile that is only clicked", async () => {
    const { store } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    fireEvent.mouseDown(tile, { button: 0 });
    fireEvent.mouseUp(tile, { button: 0 });
    fireEvent.mouseMove(tile);
    expect(store.getState().tiles.grabbedTile).toBeUndefined();
  });

  it("frees the room of a tile dropped on the not assigned, and saves it", async () => {
    const { user, api } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());

    await user.click(await findIconButton("Save"));

    await waitFor(() => expect(saved(api)).toEqual([{ colors: {}, rooms: { "1-1": null } }]));
  });

  it("frees a room from the menu, and undoes it", async () => {
    const { user, api, store } = await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Mario Rossi"));
    await user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));

    expect(store.getState().tiles.data["1-1"].roomId).toBeUndefined();
    await user.click(await findIconButton("Restore"));

    expect(store.getState().tiles.data["1-1"].roomId).toBe(2);
    await waitFor(() => expect(screen.queryByTestId("RestoreIcon")).not.toBeInTheDocument());
    expect(saved(api)).toEqual([]);
  });

  it("can not free the room of a tile without one", async () => {
    await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Sofia Greco"));
    expect(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" })).toHaveAttribute("aria-disabled", "true");
  });

  it("gives another colour to all the tiles of a booking", async () => {
    const { user, api, store } = await startApp("/app/table");
    const [tile] = await screen.findAllByText(/^Famiglia Esposito - /);
    fireEvent.contextMenu(tile);
    fireEvent.mouseEnter(await screen.findByRole("menuitem", { name: "Assegna colore" }));
    const colors = await waitFor(() => {
      const menu = screen.getAllByRole("menu").pop() as HTMLElement;
      const buttons = within(menu).getAllByRole("button");
      expect(buttons).toHaveLength(8);
      return buttons;
    });

    fireEvent.click(colors[1]);

    expect(store.getState().tiles.data["5-1"].color).toBe("booking2");
    expect(store.getState().tiles.data["5-2"].color).toBe("booking2");
    await user.click(await findIconButton("Save"));
    await waitFor(() => expect(saved(api)).toEqual([{ colors: { 5: "booking2" }, rooms: {} }]));
  });

  it("keeps the changes when they can not be saved", async () => {
    const { user, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());
    server.use(http.post(url("assignments"), () => HttpResponse.json({ message: "Non salvato" }, { status: 500 })));

    await user.click(await findIconButton("Save"));

    expect(await findMessage("Non salvato")).toBeInTheDocument();
    expect(await findIconButton("Save")).toBeInTheDocument();
    expect(store.getState().tiles.roomChanges).toEqual({ "1-1": { originalRoom: 2, newRoom: undefined } });
  });
});

describe("details of a tile", () => {
  async function openDetails(name: string, prepare?: (api: FakeApi) => void) {
    const app = await startApp("/app/table", { prepare });
    await app.user.click(await findTile(name));
    const details = await screen.findByRole("presentation");
    await within(details).findByText("Ospiti");
    return { ...app, details: within(details) };
  }

  it("shows the stay and its guests", async () => {
    const { details, api } = await openDetails("Luca D'Angelo");

    expect(await details.findByText("Nicolò D'Angelo")).toBeInTheDocument();
    expect(details.getByText(`${italianDate("2027-03-14")} - ${italianDate("2027-03-16")}`)).toBeInTheDocument();
    expect(details.getByText("2 persone")).toBeInTheDocument();
    expect(details.getByText("Camera Matrimoniale")).toBeInTheDocument();
    expect(details.getByText("Camera 101")).toBeInTheDocument();
    expect(details.getByText(`${italianDate("1970-01-15")} - Forlì (FC) - Italia`)).toBeInTheDocument();
    expect(details.getByText(`${italianDate("1971-02-15")} - Francia`)).toBeInTheDocument();
    expect(api.callsTo("GET", "clients/by-tile").map(({ path }) => path)).toEqual(["clients/by-tile?bookingId=3&tileId=3-1"]);
  });

  const tooMany = "La stanza assegnata all'occupazione non è dedicata a questa quantità degli ospiti.";
  const otherType = "La tipologia della stanza assegnata non coincide con quella richiesta dall'occupazione.";
  const notPaid = "Il bonifico non è stato confermato";

  it.each([
    ["nothing for a room that fits", "Mario Rossi", []],
    ["too many people for the room", "Luca D'Angelo", [tooMany]],
    ["a room of another type", "Anna Verdi", [otherType]],
    ["a bank transfer that has not arrived", "Hans Müller", [notPaid]],
    ["nothing for a tile without a room", "Sofia Greco", []],
  ])("warns about %s", async (_, name, warnings) => {
    const { details } = await openDetails(name);
    expect([tooMany, otherType, notPaid].filter(text => details.queryByText(text))).toEqual(warnings);
  });

  it.each([
    ["the transfer has arrived", { depositConfirmed: true }],
    ["it is not paid by transfer", { isBankTransfer: false }],
    ["there is no deposit", { deposit: 0 }],
  ])("does not warn about the transfer when %s", async (_, change) => {
    const { details } = await openDetails("Hans Müller", ({ data }) => { Object.assign(data.bookings[5], change); });
    expect(details.queryByText(notPaid)).not.toBeInTheDocument();
  });

  it("warns about too few people for the room", async () => {
    const { details } = await openDetails("Giulia Bianchi", ({ data }) => { data.bookings[1].tiles[0].clients.splice(1); });
    expect(details.getByText(tooMany)).toBeInTheDocument();
  });

  it("leads to the booking", async () => {
    const { details, user, path, store } = await openDetails("Mario Rossi");
    await user.click(await details.findByRole("button", { name: "Mostra prenotazione" }));

    expect(path()).toBe("/app/bookings/2027-03-10/1");
    expect(store.getState().bookingsForm).toEqual({ from: "2027-03-10", to: "2027-03-13", name: "" });
  });

  it("closes with Escape", async () => {
    const { user } = await openDetails("Mario Rossi");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("presentation")).not.toBeInTheDocument());
  });

  it("has the same menu as the tile", async () => {
    const { user, store } = await openDetails("Mario Rossi");
    await user.click(iconButton("MoreVertOutlined", screen.getByRole("presentation")));
    await user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    expect(store.getState().tiles.data["1-1"].roomId).toBeUndefined();
  });
});
