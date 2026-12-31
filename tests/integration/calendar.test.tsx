import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { delay, http, HttpResponse, url, type FakeApi } from "../fake-api";
import { findIconButton, findMessage, findTile, hold, iconButton, italianDate, queryTile, server, startApp } from "./app";

const periods = (api: FakeApi) => api.callsTo("GET", "bookings").map(({ path }) => path.split("?")[1]);
const saved = (api: FakeApi) => api.callsTo("POST", "assignments").map(({ body }) => body);

/** The places where the held tile can be dropped, from the first room to the last. */
function dropZones(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".MuiBox-root"))
    .filter(element => window.getComputedStyle(element).borderStyle.includes("dashed"));
}

function grab(tile: HTMLElement): void {
  fireEvent.mouseDown(tile, { button: 0 });
  fireEvent.mouseMove(tile);
}

function dropOn(target: HTMLElement): void {
  fireEvent.mouseUp(target, { button: 0 });
}

const dayNames = () => screen.getAllByText(/^(Lun|Mar|Mer|Gio|Ven|Sab|Dom)$/).map(day => day.parentElement?.textContent);

/** jsdom knows no distances. */
function mouseMove(movementX: number, movementY: number): MouseEvent {
  return Object.defineProperties(new MouseEvent("mousemove", { bubbles: true, cancelable: true }), {
    movementX: { value: movementX }, movementY: { value: movementY },
  });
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
    // without the word "Camera"
    expect(["101", "102", "201", "202"].map(number => screen.getByText(number).parentElement?.textContent))
      .toEqual(["101Singola", "102Matrimoniale", "201Tripla", "202Suite"]);
    expect(periods(api)).toEqual(["from=2027-03-10&to=2027-04-08"]);
    expect(saved(api)).toEqual([]);
  });

  it("names every day", async () => {
    await startApp("/app/table");
    await findTile("Mario Rossi");
    const days = dayNames();
    expect(days).toHaveLength(30);
    expect(days.slice(0, 5)).toEqual(["Mer10", "Gio11", "Ven12", "Sab13", "Dom14"]);
    expect(days.slice(17, 20)).toEqual(["Sab27", "Dom28", "Lun29"]);
    expect(days.pop()).toBe("Gio8");
  });

  it("removes the word Camera also when it is written small", async () => {
    await startApp("/app/table", { prepare: ({ data }) => { data.floors[0].rooms[0].type = "camera Doppia"; } });
    await findTile("Mario Rossi");
    expect(screen.getByText("101").parentElement).toHaveTextContent(/^101Doppia$/);
  });

  it("shows empty rows as long as there are no floors", async () => {
    const { api } = await startApp("/app/table", { prepare: ({ data }) => {
      data.floors = [];
      data.bookings = [];
    } });
    await waitFor(() => expect(api.callsTo("GET", "bookings")).toHaveLength(1));
    expect(document.querySelectorAll(".MuiSkeleton-root").length).toBeGreaterThan(4);
  });

  it("shows a booking that arrives on the last day", async () => {
    await startApp("/app/table", { prepare: ({ data }) => {
      const [booking] = data.bookings;
      booking.from = booking.tiles[0].from = "2027-04-08";
      booking.to = "2027-04-11";
    } });
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
  });

  it("hides a booking without a room that arrives after the last day", async () => {
    const { store } = await startApp("/app/table", { prepare: ({ data }) => {
      const greco = data.bookings.find(({ name }) => name === "Sofia Greco");
      greco!.from = greco!.tiles[0].from = "2027-03-25";
      greco!.to = "2027-03-28";
    } });
    expect(await findTile("Sofia Greco")).toBeInTheDocument();
    const { updateColums } = await import("../../src/redux/tableSlice");
    act(() => { store.dispatch(updateColums({ columns: 15 })); });
    expect(queryTile("Sofia Greco")).not.toBeInTheDocument();
  });

  it("shows a room that was added in the meantime", async () => {
    const { api, store } = await startApp("/app/table");
    await findTile("Mario Rossi");
    api.data.floors[0].rooms.push({ id: 6, floorId: 1, number: "104", type: "Camera Matrimoniale" });
    api.data.floors.push({ id: 3, name: "secondo piano", rooms: [{ id: 7, floorId: 3, number: "301", type: "Suite" }] });
    const { api: requests } = await import("../../src/api");
    act(() => { void store.dispatch(requests.endpoints.getCurrentUser.initiate(null, { forceRefetch: true })); });
    expect(await screen.findByText("104")).toBeInTheDocument();
    expect(screen.getByText("301")).toBeInTheDocument();

    grab(await findTile("Mario Rossi"));
    // 101, 103 and the two new ones
    await waitFor(() => expect(dropZones()).toHaveLength(4));
    dropOn(notAssigned());
  });

  it("shows that the bookings are on their way", async () => {
    const { user } = await startApp("/app/table");
    await findTile("Mario Rossi");
    const loading = () => screen.queryAllByRole("progressbar").length;
    expect(loading()).toBe(0);

    hold("bookings");
    await user.click(iconButton("ChevronRightOutlined"));
    // one for each floor and one for the not assigned
    await waitFor(() => expect(loading()).toBe(3));
    await user.click(iconButton("VisibilityOutlined"));
    await waitFor(() => expect(loading()).toBe(1));
  });

  it("scrolls all floors and the dates together, and keeps the position", async () => {
    const { user, store } = await startApp("/app/table");
    const scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo;
    const tile = await findTile("Mario Rossi");
    const scroll = (from: HTMLElement, left: number) => {
      // the first element around it that listens
      for (let element: HTMLElement | null = from; element; element = element.parentElement) {
        element.scrollLeft = left;
        fireEvent.scroll(element);
        element.scrollLeft = 0;
        if (store.getState().table.scrollLeft === left) {
          return;
        }
      }
    };

    scroll(tile, 120);
    expect(store.getState().table.scrollLeft).toBe(120);
    expect(scrollTo.mock.calls.filter(([left, top]) => left === 120 && top === 0)).toHaveLength(3);
    let dates: HTMLElement | null = screen.getAllByText("Mer")[0];
    while (dates && !dates.style.left) {
      dates = dates.parentElement;
    }
    expect(dates?.style.left).toBe("-120px");

    scrollTo.mockClear();
    await user.click(iconButton("VisibilityOutlined"));
    await screen.findByText("piano terra");
    expect(scrollTo.mock.calls).toContainEqual([120, 0]);

    scrollTo.mockClear();
    act(() => { store.dispatch({ type: "table/scrollX", payload: 40 }); });
    expect(scrollTo.mock.calls).toEqual([[40, 0]]);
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

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "15 Giorni" }));

    expect(await screen.findByText("Mar 2027")).toBeInTheDocument();
    await waitFor(() => expect(queryTile("Elena Ricci")).not.toBeInTheDocument());
    expect(periods(api)).toContain("from=2027-03-10&to=2027-03-24");
    expect(dayNames()).toHaveLength(15);
    expect(dayNames().pop()).toBe("Mer24");
  });

  it.each([
    ["2027-12-20", "Dic 2027 - Gen 2028"],
    ["2027-05-01", "Mag 2027"],
    ["2027-06-15", "Giu - Lug 2027"],
    ["2027-07-15", "Lug - Ago 2027"],
    ["2027-09-01", "Set 2027"],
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

    await user.click(await screen.findByRole("button", { name: "Mar - Apr 2027" }));
    await screen.findByRole("gridcell", { name: "25" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("gridcell")).not.toBeInTheDocument());
  });

  it("shows the panoramic view and goes back", async () => {
    const { user } = await startApp("/app/table");
    await findTile("Mario Rossi");

    await user.click(iconButton("VisibilityOutlined"));
    expect(await screen.findByText("piano terra")).toBeInTheDocument();
    expect(queryTile("Mario Rossi")).not.toBeInTheDocument();

    // each night takes the second half of its day and the first half of the next one
    const { default: theme } = await import("../../src/components/m3/theme");
    const halves = (color: string) => {
      const example = document.createElement("i");
      example.style.backgroundColor = color;
      return Array.from(document.querySelectorAll<HTMLElement>("body *"))
        .filter(element => window.getComputedStyle(element).backgroundColor === example.style.backgroundColor).length;
    };
    // Mario Rossi: three nights. Elena Ricci: the last three days shown
    expect(halves(theme.palette.booking1Container.main)).toBe(6 + 5);
    // Giulia Bianchi: came two days before the first day shown, leaves on the third
    expect(halves(theme.palette.booking2Container.main)).toBe(5);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    await user.click(iconButton("ChevronRightOutlined"));
    // Elena Ricci: three more nights, and the morning of the first day shown
    await waitFor(() => expect(halves(theme.palette.booking1Container.main)).toBe(7));
    await user.click(iconButton("ChevronLeftOutlined"));
    await waitFor(() => expect(halves(theme.palette.booking1Container.main)).toBe(6 + 5));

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

describe("signs on a tile", () => {
  type Change = (api: FakeApi) => void;
  const board = { BB: "FreeBreakfastOutlined", HB: "RestaurantOutlined", RO: "BedOutlined" };

  it.each<[string, "error" | "warning" | null, keyof typeof board, boolean, Change?]>([
    ["Mario Rossi", null, "BB", false],
    ["Maria Teresa Colonna", null, "BB", false],
    ["Giulia Bianchi", null, "HB", false],
    ["Luca D'Angelo", "error", "BB", false],
    ["Anna Verdi", "warning", "RO", false],
    ["Sofia Greco", null, "RO", false],
    ["Hans Müller", null, "BB", true],
    ["Giulia Bianchi", "error", "HB", false, ({ data }) => { data.bookings[1].tiles[0].clients.splice(1); }],
    ["Hans Müller", null, "BB", false, ({ data }) => { data.bookings[5].depositConfirmed = true; }],
    ["Hans Müller", null, "BB", false, ({ data }) => { data.bookings[5].isBankTransfer = false; }],
    ["Hans Müller", null, "BB", false, ({ data }) => { data.bookings[5].deposit = 0; }],
  ])("of %s: alert %s, board %s, unpaid transfer %s", async (name, alert, meals, unpaid, prepare) => {
    const { user } = await startApp("/app/table", { prepare });
    const title = await findTile(name);
    const tile = title.closest(".MuiBadge-root") as HTMLElement;
    const { default: theme } = await import("../../src/components/m3/theme");
    const colors = { error: theme.palette.error.light, warning: theme.palette.warning.dark };

    const badge = window.getComputedStyle(tile.querySelector(".MuiBadge-badge") as HTMLElement).backgroundColor;
    const expected = document.createElement("i");
    expected.style.backgroundColor = alert ? colors[alert] : "";
    expect(["", "rgba(0, 0, 0, 0)", "transparent"].includes(badge) ? "" : badge).toBe(expected.style.backgroundColor);

    await user.click(title);
    const details = await screen.findByRole("presentation");
    for (const place of [tile, details]) {
      expect(Object.values(board).filter(icon => within(place).queryByTestId(`${icon}Icon`))).toEqual([board[meals]]);
      expect(within(place).queryAllByTestId("CreditCardOffIcon").length > 0).toBe(unpaid);
    }
  });
});

describe("menu of a tile", () => {
  // an open menu hides the one behind it from assistive technology
  const menus = () => screen.queryAllByRole("menu", { hidden: true });

  it("opens where the mouse is, instead of the menu of the browser", async () => {
    const { user } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    // false: the menu of the browser stays closed
    expect(fireEvent.contextMenu(tile, { clientX: 200, clientY: 150 })).toBe(false);
    const menu = await screen.findByRole("menu");
    expect((menu.closest(".MuiPaper-root") as HTMLElement).style).toMatchObject({ top: "150px", left: "200px" });

    await user.keyboard("{Escape}");
    await waitFor(() => expect(menus()).toHaveLength(0));
  });

  it("shows the colours only while they are pointed at", async () => {
    await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    fireEvent.contextMenu(tile);
    const colors = await screen.findByRole("menuitem", { name: "Assegna colore" });
    fireEvent.mouseEnter(colors);
    await waitFor(() => expect(menus()).toHaveLength(2));
    fireEvent.mouseEnter(screen.getByText("Rimuovi occupazione").closest("[role=menuitem]") as HTMLElement);
    await waitFor(() => expect(menus()).toHaveLength(1));

    fireEvent.mouseEnter(colors);
    await waitFor(() => expect(menus()).toHaveLength(2));
    fireEvent.click(within(menus()[1]).getAllByRole("button", { hidden: true })[2]);
    await waitFor(() => expect(menus()).toHaveLength(0));

    // the colours do not come back by themselves
    fireEvent.contextMenu(tile);
    await waitFor(() => expect(menus()).toHaveLength(1));
  });
});

describe("assigning rooms", () => {
  it("moves the tile with the mouse, and lets it go back", async () => {
    const { store } = await startApp("/app/table");
    vi.stubGlobal("scrollY", 20);
    const title = await findTile("Mario Rossi");
    act(() => { store.dispatch({ type: "table/scrollX", payload: 30 }); });
    const moveBy = (movementX: number, movementY: number) => {
      const event = mouseMove(movementX, movementY);
      fireEvent(title, event);
      return event.defaultPrevented;
    };

    grab(title);
    let tile = title;
    while (!tile.style.translate) {
      tile = tile.parentElement as HTMLElement;
    }
    expect(tile.style.translate).toBe("-30px -20px");
    expect(tile).toHaveStyle({ position: "fixed" });
    // no text is selected on the way
    expect(moveBy(100, 50)).toBe(true);
    // the first move starts again from the place of the tile
    const start = tile.style.translate.split(" ").map(Number.parseFloat);
    fireEvent(window, mouseMove(7, -3));
    expect(tile.style.translate).toBe(`${start[0] + 7}px ${start[1] - 3}px`);

    dropOn(await findTile("Giulia Bianchi"));
    expect(tile.style.translate).toBe("-30px -20px");
    expect(tile).toHaveStyle({ position: "fixed" });
    fireEvent.transitionEnd(tile);
    expect(tile).toHaveStyle({ position: "relative" });

    fireEvent(window, mouseMove(7, -3));
    expect(tile.style.translate).toBe("-30px -20px");
  });

  it("lets a tile go when its page is left", async () => {
    const { user, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    expect(store.getState().tiles.grabbedTile).toBeDefined();
    await user.click(iconButton("VisibilityOutlined"));
    await screen.findByText("piano terra");
    expect(store.getState().tiles.grabbedTile).toBeUndefined();
  });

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

  it("offers free rooms for a booking that started before the first day", async () => {
    await startApp("/app/table");
    grab(await findTile("Giulia Bianchi"));
    // 101, 103 and 202 are free until the 12th, 102 is not
    await waitFor(() => expect(dropZones()).toHaveLength(3));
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

  it("does not drop a tile with the right button", async () => {
    const { store } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    grab(tile);
    await waitFor(() => expect(dropZones()).not.toEqual([]));
    fireEvent.mouseUp(dropZones()[0], { button: 2 });
    fireEvent.mouseUp(notAssigned(), { button: 2 });
    expect(store.getState().tiles.roomChanges).toEqual({});
  });

  it("hides the buttons while it saves", async () => {
    const { user } = await startApp("/app/table");
    const sent = hold("assignments");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());
    await user.click(await findIconButton("Save"));
    await waitFor(() => expect(screen.queryByTestId("SaveIcon")).not.toBeInTheDocument());
    expect(sent).toEqual(["POST"]);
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

describe("dragging in a calendar that is scrolled to the side", () => {
  it("works also when the mouse moves right after it was pressed", async () => {
    const { store } = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    act(() => { store.dispatch({ type: "table/scrollX", payload: 300 }); });
    // like in a browser: only promises are run between two events, not what React does a moment later
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    tile.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    await Promise.resolve();
    tile.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    await delay(50);
    vi.unstubAllGlobals();
    expect(store.getState().tiles.grabbedTile).toBe("1-1");
    dropOn(notAssigned());
    expect(store.getState().tiles.roomChanges).toEqual({ "1-1": { originalRoom: 2, newRoom: undefined } });
  });

  it("goes on while the calendar is scrolled", async () => {
    const { store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    act(() => { store.dispatch({ type: "table/scrollX", payload: 300 }); });
    expect(store.getState().tiles.grabbedTile).toBe("1-1");
    dropOn(notAssigned());
    expect(store.getState().tiles.roomChanges).toEqual({ "1-1": { originalRoom: 2, newRoom: undefined } });
  });
});

describe("dragging with a finger", () => {
  type Place = { x: number, y: number, id?: number };
  const START = { x: 100, y: 300 };

  function touch(tile: HTMLElement, type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", ...places: Place[]): boolean {
    const touches = places.map(({ x, y, id = 1 }) => ({ identifier: id, target: tile, clientX: x, clientY: y }));
    // false when the browser is kept from doing what it does by itself
    return !fireEvent[type](tile, { touches: type === "touchStart" || type === "touchMove" ? touches : [], changedTouches: touches });
  }

  const wait = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));

  async function start() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = await startApp("/app/table");
    const tile = await findTile("Mario Rossi");
    const held = () => app.store.getState().tiles.grabbedTile;
    const changes = () => app.store.getState().tiles.roomChanges;
    return { ...app, tile, held, changes };
  }

  /** jsdom draws nothing, so it does not know what is at a point. */
  function putUnderFinger(element: () => HTMLElement | null) {
    const asked = vi.fn<(x: number, y: number) => HTMLElement | null>(element);
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: asked });
    return asked;
  }

  const menu = () => screen.queryByRole("menuitem", { name: "Rimuovi occupazione" });

  it("moves a tile that was held for a moment", async () => {
    const { tile, held, changes } = await start();
    const asked = putUnderFinger(() => dropZones()[1]);
    touch(tile, "touchStart", START);
    await wait(350);
    expect(held()).toBeUndefined();
    await wait(100);
    expect(held()).toBe("1-1");

    let moved = tile;
    while (!moved.style.translate) {
      moved = moved.parentElement as HTMLElement;
    }
    // the page must not scroll
    expect(touch(tile, "touchMove", { x: 107.5, y: 340 })).toBe(true);
    expect(moved.style.translate).toBe("7.5px 40px");
    expect(touch(tile, "touchMove", { x: 90, y: 200 })).toBe(true);
    expect(moved.style.translate).toBe("-10px -100px");

    // nor open the booking
    expect(touch(tile, "touchEnd", { x: 90, y: 200 })).toBe(true);
    expect(asked).toHaveBeenCalledExactlyOnceWith(90, 200);
    expect(changes()).toEqual({ "1-1": { originalRoom: 2, newRoom: 3 } });
    expect(held()).toBeUndefined();
    expect(menu()).not.toBeInTheDocument();
  });

  it.each([
    ["outside of the free rooms", () => screen.getByText("201")],
    ["outside of the page", () => null],
  ])("puts a tile back that is let go %s", async (_, element) => {
    const { tile, held, changes } = await start();
    putUnderFinger(element);
    touch(tile, "touchStart", START);
    await wait(450);
    touch(tile, "touchMove", { x: 100, y: 200 });
    touch(tile, "touchEnd", { x: 100, y: 200 });
    expect(held()).toBeUndefined();
    expect(changes()).toEqual({});
    expect(dropZones()).toHaveLength(0);
  });

  it("leaves swipes to the browser", async () => {
    const { tile, held } = await start();
    touch(tile, "touchStart", START);
    expect(touch(tile, "touchMove", { x: 100, y: 311 })).toBe(false);
    await wait(500);
    expect(held()).toBeUndefined();
    expect(touch(tile, "touchMove", { x: 100, y: 330 })).toBe(false);
    expect(touch(tile, "touchEnd", { x: 100, y: 330 })).toBe(false);
  });

  it("leaves taps to the browser", async () => {
    const { tile, held } = await start();
    touch(tile, "touchStart", START);
    await wait(100);
    expect(touch(tile, "touchEnd", START)).toBe(false);
    await wait(500);
    expect(held()).toBeUndefined();
    expect(menu()).not.toBeInTheDocument();
  });

  it("opens the menu when the finger trembles, but does not move", async () => {
    const { tile, held, changes } = await start();
    const asked = putUnderFinger(notAssigned);
    touch(tile, "touchStart", START);
    expect(touch(tile, "touchMove", { x: 106, y: 308 })).toBe(false);
    await wait(450);
    expect(held()).toBe("1-1");
    // the browser wants to open it earlier, while the finger can still move
    expect(fireEvent.contextMenu(tile)).toBe(false);
    expect(menu()).not.toBeInTheDocument();
    expect(touch(tile, "touchMove", { x: 94, y: 292 })).toBe(true);

    expect(touch(tile, "touchEnd", { x: 94, y: 292 })).toBe(true);
    expect(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" })).toBeInTheDocument();
    expect(held()).toBeUndefined();
    expect(asked).not.toHaveBeenCalled();
    expect(changes()).toEqual({});
  });

  it("can put a tile back where it was picked up", async () => {
    const { tile, changes } = await start();
    const asked = putUnderFinger(() => screen.getByText("102"));
    touch(tile, "touchStart", START);
    await wait(450);
    touch(tile, "touchMove", { x: 100, y: 200 });
    touch(tile, "touchMove", START);
    touch(tile, "touchEnd", START);
    expect(asked).toHaveBeenCalledOnce();
    expect(menu()).not.toBeInTheDocument();
    expect(changes()).toEqual({});
  });

  it("puts the tile back when the browser takes the finger away", async () => {
    const { tile, held, changes } = await start();
    const asked = putUnderFinger(notAssigned);
    touch(tile, "touchStart", START);
    touch(tile, "touchCancel", START);
    await wait(500);
    expect(held()).toBeUndefined();

    touch(tile, "touchStart", START);
    await wait(450);
    touch(tile, "touchMove", { x: 100, y: 200 });
    touch(tile, "touchCancel", { x: 100, y: 200 });
    expect(held()).toBeUndefined();
    expect(asked).not.toHaveBeenCalled();
    expect(changes()).toEqual({});
  });

  it("follows only the finger that picked the tile up", async () => {
    const { tile, held, changes } = await start();
    putUnderFinger(notAssigned);
    touch(tile, "touchStart", START);
    await wait(450);
    const other = { x: 10, y: 10, id: 2 };
    touch(tile, "touchStart", other);
    touch(tile, "touchMove", other);
    touch(tile, "touchEnd", other);
    touch(tile, "touchCancel", other);
    await wait(500);
    expect(held()).toBe("1-1");
    touch(tile, "touchMove", { x: 100, y: 200 });
    touch(tile, "touchEnd", { x: 100, y: 200 });
    expect(changes()).toEqual({ "1-1": { originalRoom: 2, newRoom: undefined } });
  });

  it("leaves two fingers to the browser", async () => {
    const { tile, held } = await start();
    touch(tile, "touchStart", START);
    touch(tile, "touchStart", START, { x: 200, y: 300, id: 2 });
    await wait(500);
    expect(held()).toBeUndefined();
  });

  it("does not pick up a tile that is not there any more", async () => {
    const { tile, held, user } = await start();
    touch(tile, "touchStart", START);
    await user.click(iconButton("VisibilityOutlined"));
    await screen.findByText("piano terra");
    await wait(500);
    expect(held()).toBeUndefined();
  });

  it("scrolls the calendar near the top and the bottom of the page", async () => {
    const { tile } = await start();
    const scrollBy = vi.fn<(x: number, y: number) => void>();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("innerHeight", 800);
    const header = document.querySelector("header") as HTMLElement;
    vi.spyOn(header, "getBoundingClientRect").mockReturnValue({ bottom: 100 } as DOMRect);
    putUnderFinger(() => null);
    /** How far the page scrolls in a second. */
    const speedAt = async (y: number) => {
      touch(tile, "touchMove", { x: 100, y });
      await wait(100);
      scrollBy.mockClear();
      await wait(1000);
      expect(scrollBy.mock.calls.every(([x]) => x === 0)).toBe(true);
      return scrollBy.mock.calls.reduce((sum, [, distance]) => sum + distance, 0);
    };

    touch(tile, "touchStart", { x: 100, y: 790 });
    await wait(450);
    // not before the finger moves
    touch(tile, "touchMove", { x: 100, y: 789 });
    await wait(100);
    expect(scrollBy).not.toHaveBeenCalled();

    expect(await speedAt(400)).toBe(0);
    expect(await speedAt(720)).toBeCloseTo(0);
    expect(await speedAt(180)).toBeCloseTo(0);
    const near = (value: number, expected: number) => expect(Math.abs(value - expected)).toBeLessThan(40);
    near(await speedAt(760), 400);
    near(await speedAt(800), 800);
    near(await speedAt(900), 800);
    near(await speedAt(140), -400);
    near(await speedAt(100), -800);
    near(await speedAt(50), -800);

    touch(tile, "touchEnd", { x: 100, y: 50 });
    scrollBy.mockClear();
    await wait(200);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});

describe("name of a floor", () => {
  it.each([" piano  terra ", "piano terra"])("is written with capital letters: '%s'", async (name) => {
    await startApp("/app/table", { prepare: ({ data }) => { data.floors[0].name = name; } });
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
    expect(screen.getByText("Piano Terra")).toBeInTheDocument();
  });
});

describe("changes that are not saved yet", () => {
  /** Asks for the bookings again, as it happens every three minutes and when the window gets the focus. */
  async function refresh(store: Awaited<ReturnType<typeof startApp>>["store"]) {
    const { api: requests } = await import("../../src/api");
    await act(async () => { await store.dispatch(requests.endpoints.getBookings.initiate(store.getState().table.lastFetchPeriod, { forceRefetch: true })); });
  }

  it("stay when the bookings are loaded again, and can be saved", async () => {
    const { user, api, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());
    api.data.bookings.find(({ name }) => name === "Anna Verdi")!.name = "Bruno Gialli";
    await refresh(store);

    expect(await findTile("Bruno Gialli")).toBeInTheDocument();
    expect(screen.queryByText(/annullate/)).not.toBeInTheDocument();
    await user.click(await findIconButton("Save"));
    await waitFor(() => expect(saved(api)).toEqual([{ colors: {}, rooms: { "1-1": null } }]));
    await waitFor(() => expect(store.getState().tiles.roomChanges).toEqual({}));
    expect(store.getState().tiles.data["1-1"].roomId).toBeUndefined();
  });

  it.each([
    [["Luca D'Angelo"], "Luca D'Angelo"],
    [["Mario Rossi", "Luca D'Angelo"], "Mario Rossi, Luca D'Angelo"],
    [["Mario Rossi", "Luca D'Angelo", "Anna Verdi"], "Mario Rossi, Luca D'Angelo e un'altra"],
    [["Mario Rossi", "Luca D'Angelo", "Anna Verdi", "Hans Müller"], "Mario Rossi, Luca D'Angelo e altre 2"],
  ])("are dropped when the bookings %s were cancelled, with a message", async (names, text) => {
    const { api, store } = await startApp("/app/table");
    for (const name of names) {
      grab(await findTile(name));
      dropOn(notAssigned());
    }
    for (const booking of api.data.bookings) {
      if (names.includes(booking.name.replace("&#39;", "'"))) {
        booking.status = "cancelled";
      }
    }
    await refresh(store);

    expect(await findMessage(`Modifiche non salvate annullate, i dati sono cambiati nel frattempo: ${text}`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("SaveIcon")).not.toBeInTheDocument());
  });

  it("stay when the app saves the colour of a new booking", async () => {
    const { api, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());
    api.data.bookings.find(({ name }) => name === "Anna Verdi")!.color = undefined;
    await refresh(store);

    await waitFor(() => expect(saved(api)).toEqual([{ colors: { 4: expect.any(String) }, rooms: {} }]));
    await refresh(store);
    expect(store.getState().tiles.roomChanges).toEqual({ "1-1": { originalRoom: 2, newRoom: undefined } });
    expect(await findIconButton("Save")).toBeInTheDocument();
    // the colour is chosen only once
    expect(saved(api)).toHaveLength(1);
  });

  it.each([
    ["the bookings", 200, false],
    ["an error", 500, true],
  ])("are saved while the bookings are loaded, which then bring %s from before", async (_, status, isError) => {
    const { user, api, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());

    let answer = (): void => undefined;
    const held = new Promise<void>(resolve => { answer = resolve; });
    const before = api.data.bookings.map(booking => ({ ...booking, tiles: booking.tiles.map(({ clients, ...tile }) => ({ ...tile, persons: clients.length })) }));
    let requests = 0;
    server.use(http.get(url("bookings"), async () => {
      requests++;
      await held;
      return HttpResponse.json(status === 200 ? before : { message: "Non riuscito" }, { status });
    }, { once: true }));
    const refreshed = refresh(store);
    await waitFor(() => expect(requests).toBe(1));
    await user.click(await findIconButton("Save"));
    await waitFor(() => expect(store.getState().tiles.roomChanges).toEqual({}));
    answer();
    await refreshed;

    expect(store.getState().tiles.data["1-1"].roomId).toBeUndefined();
    expect(screen.queryAllByText("Non riuscito")).toHaveLength(isError ? 1 : 0);
  });

  it("stay when another period is shown and the bookings come from the cache", async () => {
    const { user, api, store } = await startApp("/app/table");
    grab(await findTile("Mario Rossi"));
    await waitFor(() => expect(dropZones()).toHaveLength(2));
    dropOn(dropZones()[1]);
    await user.click(await findIconButton("Save"));
    await waitFor(() => expect(store.getState().tiles.roomChanges).toEqual({}));
    grab(await findTile("Mario Rossi"));
    dropOn(notAssigned());

    await user.click(iconButton("ChevronRightOutlined"));
    await waitFor(() => expect(queryTile("Mario Rossi")).not.toBeInTheDocument());
    await waitFor(() => expect(periods(api)).toHaveLength(2));
    await user.click(iconButton("ChevronLeftOutlined"));
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
    await waitFor(() => expect(periods(api)).toHaveLength(3));

    expect(store.getState().tiles.roomChanges).toEqual({ "1-1": { originalRoom: 3, newRoom: undefined } });
    expect(screen.queryByText(/annullate/)).not.toBeInTheDocument();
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

  it("speaks of one person, and of no room when there is none", async () => {
    const { details } = await openDetails("Sofia Greco", ({ data }) => { data.bookings[9].tiles[0].clients.splice(1); });
    expect(details.getByText("1 persona")).toBeInTheDocument();
    expect(details.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it("does not lead to a booking without guests", async () => {
    const { details } = await openDetails("Mario Rossi", ({ data }) => { data.bookings[0].tiles[0].clients = []; });
    expect(details.queryByRole("button", { name: "Mostra prenotazione" })).not.toBeInTheDocument();
  });

  it("leads to the booking", async () => {
    const { details, user, path, store } = await openDetails("Anna Verdi");
    await user.click(await details.findByRole("button", { name: "Mostra prenotazione" }));

    expect(path()).toBe("/app/bookings/2027-03-15/4");
    expect(store.getState().bookingsForm).toEqual({ from: "2027-03-15", to: "2027-03-18", name: "" });
  });

  it("closes with Escape", async () => {
    const { user } = await openDetails("Mario Rossi");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("presentation")).not.toBeInTheDocument());
  });

  it("can not free the room of a tile without one, and closes the menu", async () => {
    const { user } = await openDetails("Sofia Greco");
    await user.click(iconButton("MoreVertOutlined", screen.getByRole("presentation")));
    expect(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" })).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menuitem")).not.toBeInTheDocument());
    expect(screen.getByText("Ospiti")).toBeVisible();
  });

  it("has the same menu as the tile", async () => {
    const { user, store } = await openDetails("Mario Rossi");
    await user.click(iconButton("MoreVertOutlined", screen.getByRole("presentation")));
    await user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    expect(store.getState().tiles.data["1-1"].roomId).toBeUndefined();
  });
});
