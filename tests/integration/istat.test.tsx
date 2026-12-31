import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { http, HttpResponse, url } from "../fake-api";
import { endTransition, findIconButton, findMessage, hold, iconButton, server, startApp, type App } from "./app";

const sent = ({ api }: App) => api.callsTo("POST", "istat/movements").map(({ body }) => body);

/** The row of a province or country in the lists. */
const row = (name: string) => screen.getByText(name, { selector: ".MuiTypography-titleLarge" }).parentElement?.parentElement as HTMLElement;
const entry = (name: string) => within(row(name));

async function openIstat(prepare?: Parameters<typeof startApp>[1]) {
  const app = await startApp("/app/tools", prepare);
  await app.user.click(await screen.findByText("ISTAT"));
  await screen.findByText("Germania", { selector: ".MuiTypography-titleLarge" });
  return app;
}

/** The fields of the open dialog. Every entry has its own dialog in the page, so a label must lead to the one of its own dialog. */
function fields(): { targa: HTMLElement, arrivals: HTMLElement, departures: HTMLElement } {
  const dialog = within(screen.getByRole("dialog"));
  return {
    targa: dialog.getByRole("combobox", { name: "Targa" }),
    arrivals: dialog.getByRole("spinbutton", { name: "Arrivi" }),
    departures: dialog.getByRole("spinbutton", { name: "Partenze" }),
  };
}

async function fillDialog({ user }: App, { targa, arrivals, departures }: { targa?: string, arrivals?: string, departures?: string }) {
  const dialog = within(await screen.findByRole("dialog"));
  if (targa) {
    await user.click(fields().targa);
    // the list is outside of the dialog, which hides it from assistive technology
    await user.click(await screen.findByRole("option", { name: targa, hidden: true }));
  }
  for (const [field, value] of [["arrivals", arrivals], ["departures", departures]] as const) {
    if (value !== undefined) {
      await user.clear(fields()[field]);
      if (value !== "") await user.type(fields()[field], value);
    }
  }
  return dialog;
}

/** The buttons that add an entry: Italians first, then foreigners. */
const addButtons = () => screen.getAllByTestId("AddOutlinedIcon").map(icon => icon.closest("button") as HTMLElement);

describe("ISTAT", () => {
  it("gives every field in the page an id of its own", async () => {
    await openIstat();
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it("shows yesterday's movements and the resulting presences", async () => {
    const { path } = await openIstat();

    expect(path()).toBe("/app/tools/istat");
    expect(screen.getByText("2027-03-09")).toBeInTheDocument();
    expect(screen.getByText("10 presenze precedenti")).toBeInTheDocument();
    expect(screen.getByText("12 presenze attuali")).toBeInTheDocument();
    expect(entry("MI").getByText("2 arrivi")).toBeInTheDocument();
    expect(entry("RM").getByText("3 partenze")).toBeInTheDocument();
    expect(entry("Germania").getByText("4 arrivi")).toBeInTheDocument();
  });

  it("sends the movements, then goes back to the tools", async () => {
    const app = await openIstat();
    await app.user.click(screen.getByRole("button", { name: "Accetta" }));

    expect(await findMessage("I dati sono stati mandati correttamente!")).toBeInTheDocument();
    expect(sent(app)).toEqual([app.api.data.istat]);
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(app.path()).toBe("/app/tools"));
  });

  it("dims the page behind it only while it is open, and asks for the movements every time", async () => {
    const { user, path, store, api } = await openIstat();
    expect(store.getState().layout.surfaceDim).toBe(true);
    await user.click(await findIconButton("ArrowBackOutlined"));
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(path()).toBe("/app/tools"));
    expect(store.getState().layout.surfaceDim).toBe(false);

    await user.click(await screen.findByText("ISTAT"));
    await waitFor(() => expect(api.callsTo("GET", "istat/movements")).toHaveLength(2));
  });

  it("shows nothing and can be left while the movements are on their way", async () => {
    const { user, path } = await startApp("/app/tools");
    hold("istat/movements");
    await user.click(await screen.findByText("ISTAT"));
    const back = await findIconButton("ArrowBackOutlined");
    expect(screen.queryByText(/presenze (precedenti|attuali)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/arrivi|partenze/)).not.toBeInTheDocument();
    // two empty rows in each list, and nothing to add to
    expect(screen.getAllByTestId("SwapHorizOutlinedIcon")).toHaveLength(4);
    expect(screen.queryByTestId("AddOutlinedIcon")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accetta" })).not.toBeInTheDocument();

    await user.click(back);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    endTransition(back);
    await waitFor(() => expect(path()).toBe("/app/tools"));
  });

  it("offers to add entries only once the places are known", async () => {
    const { user } = await startApp("/app/tools");
    hold("istat/countries");
    await user.click(await screen.findByText("ISTAT"));
    await screen.findByText("Germania", { selector: ".MuiTypography-titleLarge" });
    // only for the provinces
    await waitFor(() => expect(addButtons()).toHaveLength(1));
  });

  it("colours the title of a list only while its entries are under it", async () => {
    await openIstat();
    const { default: theme } = await import("../../src/components/m3/theme");
    const title = screen.getByText("Italiani").parentElement as HTMLElement;
    let list = row("MI");
    const scroll = (top: number) => {
      list.scrollTop = top;
      fireEvent.scroll(list);
    };
    expect(title).toHaveStyle({ backgroundColor: theme.palette.surfaceContainerLow.main });
    while (window.getComputedStyle(list).overflowY !== "auto") {
      list = list.parentElement as HTMLElement;
    }
    scroll(1);
    expect(title).toHaveStyle({ backgroundColor: theme.palette.surfaceVariant.main });
    scroll(0);
    expect(title).toHaveStyle({ backgroundColor: theme.palette.surfaceContainerLow.main });
  });

  it("stays on the page when the movements could not be sent", async () => {
    const app = await openIstat();
    server.use(http.post(url("istat/movements"), () => HttpResponse.json({ message: "Dati non accettati" }, { status: 400 })));
    await app.user.click(screen.getByRole("button", { name: "Accetta" }));
    expect(await findMessage("Dati non accettati")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Accetta" })).toBeInTheDocument();
    expect(app.path()).toBe("/app/tools/istat");
  });

  it("adds Italians and foreigners", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));

    await app.user.click(addButtons()[0]);
    let dialog = await fillDialog(app, { targa: "BO", arrivals: "3", departures: "1" });
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await app.user.click(addButtons()[1]);
    dialog = await fillDialog(app, { targa: "Francia", arrivals: "0", departures: "2" });
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.getByText("12 presenze attuali")).toBeInTheDocument();
    await app.user.click(screen.getByRole("button", { name: "Accetta" }));
    await waitFor(() => expect(sent(app)).toHaveLength(1));
    expect(sent(app)[0]).toEqual({
      date: "2027-03-09",
      prevTotal: 10,
      movements: [
        { italia: true, targa: "MI", arrivi: 2, partenze: 1 },
        { italia: true, targa: "RM", arrivi: 0, partenze: 3 },
        { italia: true, targa: "BO", arrivi: 3, partenze: 1 },
        { italia: false, targa: "Germania", arrivi: 4, partenze: 0 },
        { italia: false, targa: "Francia", arrivi: 0, partenze: 2 },
      ],
    });
  });

  it("starts with an empty form every time", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    const dialog = await fillDialog(app, { targa: "BO", arrivals: "3", departures: "1" });
    expect(dialog.getByText("Aggiungi targa")).toBeInTheDocument();
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await app.user.click(addButtons()[0]);
    await screen.findByRole("dialog");
    expect(fields().targa).toHaveValue("");
    expect(fields().arrivals).toHaveValue(null);
    expect(fields().departures).toHaveValue(null);
  });

  it("checks a field as soon as it was changed", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    const dialog = await fillDialog(app, { arrivals: "3" });
    await app.user.clear(fields().arrivals);
    expect(dialog.getAllByText("Il campo è obbligatorio")).toHaveLength(1);
    await app.user.type(fields().departures, "2");
    await app.user.clear(fields().departures);
    expect(dialog.getAllByText("Il campo è obbligatorio")).toHaveLength(2);
  });

  it.each([
    ["a province", { arrivals: "3", departures: "1" }],
    ["the arrivals", { targa: "BO", departures: "1" }],
    ["the departures", { targa: "BO", arrivals: "3" }],
  ])("does not add an entry without %s", async (_, values) => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    const dialog = await fillDialog(app, values);
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    expect(dialog.getAllByText("Il campo è obbligatorio")).toHaveLength(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("offers only what is not in the list yet", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    await screen.findByRole("dialog");
    await app.user.click(fields().targa);
    expect((await screen.findAllByRole("option", { hidden: true })).map(option => option.textContent)).toEqual(["BO", "NA", "TO"]);
    expect(fields().arrivals).toHaveAttribute("min", "0");
    expect(fields().departures).toHaveAttribute("min", "0");
  });

  it("offers the place of the entry that is changed, in its order", async () => {
    const app = await openIstat();
    await app.user.click(iconButton("EditOutlined", row("MI")));
    await screen.findByRole("dialog");
    await app.user.click(fields().targa);
    expect((await screen.findAllByRole("option", { hidden: true })).map(option => option.textContent)).toEqual(["BO", "MI", "NA", "TO"]);
  });

  it("opens and closes the places", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    const dialog = within(await screen.findByRole("dialog"));
    // the arrow to open them is not there
    expect(screen.queryByTestId("ArrowDropDownIcon")).not.toBeInTheDocument();
    await app.user.click(fields().targa);
    const paper = (await screen.findAllByRole("option", { hidden: true }))[0].closest(".MuiPaper-root") as HTMLElement;
    await waitFor(() => expect(paper).toHaveClass("opening"));
    // the end of the opening does not close them
    endTransition(paper);
    expect(screen.getAllByRole("option", { hidden: true })).toHaveLength(3);

    await app.user.click(fields().arrivals);
    await waitFor(() => expect(paper).not.toHaveClass("opening"));
    endTransition(paper);
    // the closed list stays in the page, but nobody sees it
    await waitFor(() => screen.queryAllByRole("option", { hidden: true }).forEach(option => expect(option).not.toBeVisible()));
    expect(dialog.getByRole("combobox")).toHaveValue("");
  });

  it("changes an entry", async () => {
    const app = await openIstat();
    await app.user.click(iconButton("EditOutlined", row("Germania")));
    const dialog = await fillDialog(app, { arrivals: "6" });
    expect(fields().targa).toHaveValue("Germania");
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));

    await waitFor(() => expect(entry("Germania").getByText("6 arrivi")).toBeInTheDocument());
    expect(screen.getByText("14 presenze attuali")).toBeInTheDocument();
  });

  it("checks an entry before it is saved", async () => {
    const app = await openIstat();
    await waitFor(() => expect(addButtons()).toHaveLength(2));
    await app.user.click(addButtons()[0]);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByText("Il campo è obbligatorio")).not.toBeInTheDocument();

    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    expect(dialog.getAllByText("Il campo è obbligatorio")).toHaveLength(3);

    await fillDialog(app, { targa: "BO", arrivals: "0", departures: "0" });
    expect(dialog.getAllByText("Almeno arrivi o partenze devono essere presenti")).toHaveLength(2);
    await app.user.click(dialog.getByRole("button", { name: "Salva" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.change(fields().arrivals, { target: { value: "-4" } });
    expect(fields().arrivals).toHaveValue(0);

    await app.user.click(dialog.getByRole("button", { name: "Cancella" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByText("BO", { selector: ".MuiTypography-titleLarge" })).not.toBeInTheDocument();
  });

  it("deletes an entry", async () => {
    const app = await openIstat();
    const deleted = row("RM");
    // the end of another animation takes nothing away
    endTransition(deleted);
    expect(deleted.style.height).toBe("");
    await app.user.click(iconButton("DeleteOutlineOutlined", deleted));
    // the space closes, then the entry goes away
    expect(deleted.style.height).toBe("0px");
    expect(row("MI").style.height).toBe("");
    expect(row("RM")).toBeInTheDocument();
    endTransition(deleted);

    await waitFor(() => expect(screen.queryByText("RM")).not.toBeInTheDocument());
    expect(screen.getByText("15 presenze attuali")).toBeInTheDocument();
  });

  it("deletes a foreign entry", async () => {
    const app = await openIstat();
    await app.user.click(iconButton("DeleteOutlineOutlined", row("Germania")));
    endTransition(row("Germania"));
    await waitFor(() => expect(screen.queryByText("Germania")).not.toBeInTheDocument());
    expect(screen.getByText("8 presenze attuali")).toBeInTheDocument();
    expect(entry("MI").getByText("2 arrivi")).toBeInTheDocument();
  });

  it("does not send fewer presences than none", async () => {
    const app = await openIstat({ prepare: ({ data }) => { data.istat.movements[1].partenze = 16; } });
    expect(screen.getByText("-1 presenze attuali")).toBeInTheDocument();

    await app.user.click(screen.getByRole("button", { name: "Accetta" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Presenze negative")).toBeInTheDocument();
    expect(sent(app)).toEqual([]);
    await app.user.click(dialog.getByRole("button", { name: "Ok" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("sends when nobody is left", async () => {
    const app = await openIstat({ prepare: ({ data }) => { data.istat.movements[1].partenze = 15; } });
    expect(screen.getByText("0 presenze attuali")).toBeInTheDocument();
    await app.user.click(screen.getByRole("button", { name: "Accetta" }));
    await waitFor(() => expect(sent(app)).toHaveLength(1));
  });

  it("goes back at once when nothing was changed", async () => {
    const app = await openIstat();
    await app.user.click(await findIconButton("ArrowBackOutlined"));
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(app.path()).toBe("/app/tools"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each<[string, (app: App) => Promise<void>]>([
    ["a deleted entry", async (app) => {
      await app.user.click(iconButton("DeleteOutlineOutlined", row("RM")));
      endTransition(row("RM"));
      await waitFor(() => expect(screen.queryByText("RM")).not.toBeInTheDocument());
    }],
    ["another province", async (app) => {
      await app.user.click(iconButton("EditOutlined", row("RM")));
      await app.user.click((await fillDialog(app, { targa: "NA" })).getByRole("button", { name: "Salva" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }],
    ["other departures", async (app) => {
      await app.user.click(iconButton("EditOutlined", row("RM")));
      await app.user.click((await fillDialog(app, { departures: "4" })).getByRole("button", { name: "Salva" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }],
  ])("asks before losing %s", async (_, change) => {
    const app = await openIstat();
    await change(app);
    await app.user.click(iconButton("ArrowBackOutlined"));
    expect(within(await screen.findByRole("dialog")).getByRole("button", { name: "No" })).toBeInTheDocument();
  });

  it("asks before losing changes", async () => {
    const app = await openIstat();
    await app.user.click(iconButton("EditOutlined", row("MI")));
    const edit = await fillDialog(app, { arrivals: "5" });
    await app.user.click(edit.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await app.user.click(iconButton("ArrowBackOutlined"));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(app.path()).toBe("/app/tools/istat");
    expect(entry("MI").getByText("5 arrivi")).toBeInTheDocument();

    await app.user.click(iconButton("ArrowBackOutlined"));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sì" }));
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(app.path()).toBe("/app/tools"));
    expect(sent(app)).toEqual([]);
  });
});
