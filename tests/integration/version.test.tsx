import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { http, HttpResponse, NOW } from "../fake-api";
import { endTransition, findIconButton, findMessage, findTile, hold, iconButton, RUNNING_VERSION, server, serveVersion, startApp } from "./app";

const MESSAGE = "È disponibile una nuova versione dell'app.";
const MINUTE = 60_000;

/** What happens when somebody comes back to the page. Resolves when the version was asked and the answer was used. */
async function comeBack(): Promise<void> {
  const fetched = vi.spyOn(window, "fetch");
  fireEvent(window, new Event("focus"));
  const request = fetched.mock.calls.findIndex(([address]) => `${address as string}`.endsWith("/index.html"));
  expect(request).toBeGreaterThanOrEqual(0);
  await act(async () => {
    await (fetched.mock.results[request].value as Promise<Response>).catch(() => undefined);
    // the text of the page is read after that
    await new Promise(resolve => setTimeout(resolve, 50));
  });
  fetched.mockRestore();
}

const message = () => screen.queryByText(MESSAGE);
const button = (name: string) => screen.getByRole("button", { name });

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
}

describe("a new version", () => {
  it("is announced on every page, until somebody answers", async () => {
    await startApp("/login", { loggedIn: false });
    await comeBack();
    expect(message()).not.toBeInTheDocument();

    serveVersion("newer");
    await comeBack();
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
    fireEvent.click(document.body);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await comeBack();
    expect(message()).toBeInTheDocument();
  });

  it.each([
    ["the connection is back", () => fireEvent(window, new Event("online"))],
    ["the page is visible again", () => fireEvent(document, new Event("visibilitychange"))],
  ])("is looked for when %s", async (_, happen) => {
    await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    happen();
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
  });

  it("is looked for every minute, but not while the page is hidden", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(NOW) });
    await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(asked).toHaveLength(0);

    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it("is not looked for any more after the app was closed", async () => {
    const { close } = await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");
    close();
    for (const [target, event] of [[window, "focus"], [window, "online"], [document, "visibilitychange"]] as const) {
      fireEvent(target, new Event(event));
    }
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(asked).toHaveLength(0);
  });

  it("is loaded when asked to", async () => {
    const { user, redirects } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Aggiorna"));
    expect(redirects).toEqual(["reload"]);
  });

  it("is announced again an hour after it was put off", async () => {
    const { user, redirects } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Più tardi"));
    await waitFor(() => expect(message()).not.toBeInTheDocument());

    vi.setSystemTime(new Date(NOW).getTime() + 59 * MINUTE);
    await comeBack();
    expect(message()).not.toBeInTheDocument();

    vi.setSystemTime(new Date(NOW).getTime() + 60 * MINUTE);
    await comeBack();
    expect(message()).toBeInTheDocument();
    expect(redirects).toEqual([]);
  });

  it("is announced at once when it is not the one that was put off", async () => {
    const { user } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Più tardi"));
    await waitFor(() => expect(message()).not.toBeInTheDocument());

    serveVersion("newest");
    await comeBack();
    expect(message()).toBeInTheDocument();
  });

  it("is not announced any more when the version of the page is put back", async () => {
    await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    expect(message()).toBeInTheDocument();

    serveVersion(RUNNING_VERSION);
    await comeBack();
    await waitFor(() => expect(message()).not.toBeInTheDocument());
  });

  it("does not follow a slow answer that is older than another one", async () => {
    await startApp("/login", { loggedIn: false });
    let answer: () => void = () => undefined;
    const slow = new Promise<void>(resolve => { answer = resolve; });
    server.use(http.get("*/index.html", async () => {
      await slow;
      return new HttpResponse("<meta name=\"version\" content=\"newer\">");
    }, { once: true }));
    fireEvent(window, new Event("focus"));

    await comeBack();
    answer();
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(message()).not.toBeInTheDocument();
  });

  it.each([
    ["no answer", () => HttpResponse.error()],
    ["an error", () => new HttpResponse("<meta name=\"version\" content=\"newer\">", { status: 503 })],
    ["a page without a version", () => new HttpResponse("<html></html>")],
    ["an empty version", () => new HttpResponse("<meta name=\"version\" content=\"\">")],
  ])("is not announced after %s", async (_, answer) => {
    await startApp("/login", { loggedIn: false });
    server.use(http.get("*/index.html", answer));
    await comeBack();
    expect(message()).not.toBeInTheDocument();
  });

  it("is not looked for while developing", async () => {
    vi.stubEnv("COMMIT", "");
    await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");
    fireEvent(window, new Event("focus"));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(asked).toHaveLength(0);
  });
});

describe("unsaved changes", () => {
  /** Tries to update, and tells whether the app asked for a confirmation. */
  async function asksToConfirm({ user, redirects }: Awaited<ReturnType<typeof startApp>>): Promise<boolean> {
    await user.click(button("Aggiorna"));
    return !redirects.includes("reload");
  }

  it("are not lost without a confirmation", async () => {
    const app = await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Mario Rossi"));
    await app.user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    await findIconButton("Save");
    serveVersion("newer");
    await comeBack();

    expect(await asksToConfirm(app)).toBe(true);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Aggiornare?")).toBeInTheDocument();
    await waitFor(() => expect(message()).not.toBeInTheDocument());
    await app.user.click(dialog.getByRole("button", { name: "No" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(app.redirects).toEqual([]);
    expect(app.store.getState().tiles.data["1-1"].roomId).toBeUndefined();

    await app.user.click(await screen.findByRole("button", { name: "Aggiorna" }));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sì" }));
    expect(app.redirects).toEqual(["reload"]);
  });

  it("are the colours too", async () => {
    const app = await startApp("/app/table");
    await findTile("Mario Rossi");
    act(() => {
      app.store.dispatch({ type: "tiles/setColor", payload: { tileId: "1-1", color: "booking2" } });
    });
    expect(Object.keys(app.store.getState().tiles.colorChanges)).not.toEqual([]);
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(true);
  });

  it("are none after they were saved", async () => {
    const app = await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Mario Rossi"));
    await app.user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    await app.user.click(await findIconButton("Save"));
    await findMessage("Modifiche salvate!");
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(false);
  });

  type Started = Awaited<ReturnType<typeof startApp>>;
  const openSettings = async (tab: string) => {
    const app = await startApp("/app/settings");
    await waitFor(() => expect(app.store.getState().user.username).toBe("reception"));
    await app.user.click(screen.getByRole("tab", { name: tab }));
    return app;
  };
  const count = ({ store }: Started) => store.getState().edits.unsaved.length;
  const openDialog = async () => within(await screen.findByRole("dialog"));

  it.each([
    ["Nome visualizzato", "Reception"],
    ["Nuova password", ""],
    ["Conferma nuova password", ""],
  ])("can be in the field '%s', until it is as before", async (label, before) => {
    const app = await openSettings("Utente");
    expect(screen.getByLabelText(label)).toHaveValue(before);
    expect(count(app)).toBe(0);
    await app.user.type(screen.getByLabelText(label), "x");
    expect(count(app)).toBe(1);
    await app.user.keyboard("{Backspace}");
    expect(count(app)).toBe(0);
  });

  it("are none for a user without a visible name", async () => {
    const app = await startApp("/app/settings", { prepare: ({ data }) => { data.user.visibleName = undefined; } });
    await waitFor(() => expect(app.store.getState().user.username).toBe("reception"));
    expect(screen.getByLabelText("Nome visualizzato")).toHaveValue("");
    expect(count(app)).toBe(0);
  });

  it("are not the old password, which the browser can fill in", async () => {
    const app = await openSettings("Utente");
    await app.user.type(screen.getByLabelText("Vecchia password"), "x");
    expect(count(app)).toBe(0);
  });

  it("are none after the user settings were saved", async () => {
    const app = await openSettings("Utente");
    await app.user.type(screen.getByLabelText("Nome visualizzato"), "x");
    await app.user.click(button("Salva"));
    await findMessage("Salvato correttamente!");
    expect(count(app)).toBe(0);

    await app.user.type(screen.getByLabelText("Vecchia password"), app.api.data.user.password);
    await app.user.type(screen.getByLabelText("Nuova password"), "new-fake");
    await app.user.type(screen.getByLabelText("Conferma nuova password"), "new-fake");
    expect(count(app)).toBe(1);
    await app.user.click(button("Aggiorna password"));
    await findMessage("La password è stata aggiornata!");
    expect(count(app)).toBe(0);
  });

  it.each([
    ["Nome visualizzato", "users/current/visible-name", "Salva"],
    ["Nuova password", "users/current/password", "Aggiorna password"],
  ])("are there while '%s' is being saved", async (label, path, save) => {
    const app = await openSettings("Utente");
    const held = hold(path);
    await app.user.type(screen.getByLabelText(label), "x");
    if (label === "Nuova password") {
      await app.user.type(screen.getByLabelText("Conferma nuova password"), "x");
    }
    await app.user.click(button(save));
    await waitFor(() => expect(held).toHaveLength(1));
    expect(count(app)).toBe(1);
  });

  it("can be in every key of the API, until they are saved", async () => {
    const app = await openSettings("Chiavi API");
    await waitFor(() => expect(document.getElementById("iperbookingHotel")).not.toHaveValue(""));
    expect(count(app)).toBe(0);
    for (const id of [
      "iperbookingHotel", "iperbookingUsername", "iperbookingPassword", "asUsername", "asPassword", "asWsKey",
      "c59Struttura", "c59Username", "c59Password",
    ]) {
      const field = document.getElementById(id) as HTMLInputElement;
      await app.user.type(field, "1");
      expect(count(app)).toBe(1);
      await app.user.type(field, "{Backspace}");
      expect(count(app)).toBe(0);
    }

    await app.user.type(document.getElementById("asWsKey") as HTMLElement, "1");
    await app.user.click(button("Salva modifiche"));
    await app.user.click((await openDialog()).getByRole("button", { name: "Sì" }));
    await waitFor(() => expect(count(app)).toBe(0));
  });

  it("can be in the name of a new floor", async () => {
    const app = await openSettings("Struttura");
    await app.user.click(await screen.findByRole("button", { name: "Crea piano" }));
    const create = await openDialog();
    expect(count(app)).toBe(0);
    await app.user.type(create.getByLabelText("Nome"), "attico");
    expect(count(app)).toBe(1);
    await app.user.click(create.getByRole("button", { name: "Cancella" }));
    expect(count(app)).toBe(0);
  });

  it("can be in a floor and in a room at once", async () => {
    const app = await openSettings("Struttura");
    await app.user.click(await screen.findByRole("button", { name: "Modifica Piano terra" }));
    await app.user.click(screen.getByRole("button", { name: "Modifica camera 201" }));
    expect(count(app)).toBe(0);
    await app.user.type(screen.getByRole("textbox", { name: "Nome" }), "x");
    expect(count(app)).toBe(1);
    await app.user.type(screen.getByRole("textbox", { name: "Numero" }), "x");
    expect(count(app)).toBe(2);
    await app.user.click(screen.getAllByRole("button", { name: "Annulla" })[0]);
    expect(count(app)).toBe(1);
    await app.user.click(screen.getByRole("button", { name: "Annulla" }));
    expect(count(app)).toBe(0);
  });

  it.each(["edited", "new"])("can be in the type of a room that is %s", async (kind) => {
    const app = await openSettings("Struttura");
    await app.user.click((await screen.findAllByRole("button", { name: kind === "new" ? "Crea camera" : "Modifica camera 101" }))[0]);
    expect(count(app)).toBe(0);
    await app.user.click(screen.getByRole("combobox", { name: "Tipologia" }));
    await app.user.click(await screen.findByRole("option", { name: "Suite" }));
    expect(count(app)).toBe(1);
  });

  it("can be in the number of a new room", async () => {
    const app = await openSettings("Struttura");
    await app.user.click((await screen.findAllByRole("button", { name: "Crea camera" }))[0]);
    await app.user.type(screen.getByRole("textbox", { name: "Numero" }), "1");
    expect(count(app)).toBe(1);
    await app.user.click(screen.getByRole("button", { name: "Annulla" }));
    expect(count(app)).toBe(0);
  });

  it("are gone with the tab they were in", async () => {
    const app = await openSettings("Utente");
    await app.user.type(screen.getByLabelText("Nome visualizzato"), "x");
    await app.user.click(screen.getByRole("tab", { name: "Struttura" }));
    expect(count(app)).toBe(0);
  });

  it.each(["Arrivi", "Partenze", "Targa"])("can be in '%s' of an open ISTAT dialog", async (label) => {
    const app = await startApp("/app/tools/istat");
    await app.user.click(await screen.findByRole("button", { name: "Aggiungi targa: Italiani" }));
    const dialog = await openDialog();
    expect(count(app)).toBe(0);
    if (label === "Targa") {
      await app.user.click(dialog.getByRole("combobox", { name: label }));
      await app.user.click((await screen.findAllByRole("option"))[0]);
    } else {
      await app.user.type(dialog.getByRole("spinbutton", { name: label }), "3");
    }
    expect(count(app)).toBe(1);
    await app.user.click(dialog.getByRole("button", { name: "Cancella" }));
    expect(count(app)).toBe(0);
  });

  it("are not in an ISTAT dialog that only shows an entry", async () => {
    const app = await startApp("/app/tools/istat");
    await app.user.click(await screen.findByRole("button", { name: "Modifica RM" }));
    const dialog = await openDialog();
    expect(count(app)).toBe(0);
    await app.user.type(dialog.getByRole("spinbutton", { name: "Arrivi" }), "1");
    expect(count(app)).toBe(1);
  });

  it("in a text are not lost without a confirmation", async () => {
    const app = await openSettings("Utente");
    await app.user.type(screen.getByLabelText("Nome visualizzato"), "x");
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(true);
    await app.user.click((await openDialog()).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Nome visualizzato")).toHaveValue("Receptionx");
    expect(app.redirects).toEqual([]);
  });

  it("can be on the ISTAT page, until it is left", async () => {
    const app = await startApp("/app/tools");
    await app.user.click(await screen.findByText("ISTAT"));
    const province = (await screen.findByText("RM", { selector: ".MuiTypography-titleLarge" })).parentElement?.parentElement as HTMLElement;
    expect(app.store.getState().edits.unsaved).toEqual([]);

    await app.user.click(iconButton("DeleteOutlineOutlined", province));
    endTransition(province);
    await waitFor(() => expect(app.store.getState().edits.unsaved).toHaveLength(1));
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(true);
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await app.user.click(iconButton("ArrowBackOutlined"));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sì" }));
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(app.path()).toBe("/app/tools"));
    expect(app.store.getState().edits.unsaved).toEqual([]);
    expect(await asksToConfirm(app)).toBe(false);
  });
});
