import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import theme from "../../src/components/m3/theme";
import { http, url } from "../fake-api";
import { endTransition, findIconButton, findMessage, findTile, hold, iconButton, refuse, startApp, type App } from "./app";

async function openTab(name: string, options?: Parameters<typeof startApp>[1]) {
  const app = await startApp("/app/settings", options);
  await waitFor(() => expect(app.store.getState().user.username).toBe("reception"));
  await app.user.click(screen.getByRole("tab", { name }));
  return app;
}

const bodies = ({ api }: App, method: string, path: string) => api.callsTo(method, path).map(({ body }) => body);

/** The part of the page about a floor or a room, found by its title. */
const block = (title: string) => screen.getByText(title).parentElement?.parentElement as HTMLElement;
const button = (icon: string, container?: HTMLElement) => iconButton(icon, container);
const defaultSurface = () => theme.palette.surface.main;
const dialog = async () => within(await screen.findByRole("dialog"));

describe("user", () => {
  it("shows no message and no error before anything is done", async () => {
    await openTab("Utente");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Password non può essere vuota")).not.toBeInTheDocument();
    for (const label of ["Vecchia password", "Nuova password", "Conferma nuova password"]) {
      expect(screen.getByLabelText(label)).toHaveValue("");
      expect(screen.getByLabelText(label)).toBeValid();
    }
  });

  it("starts with the visible name of today", async () => {
    const { user } = await startApp("/app/tools");
    await user.click(await findIconButton("AccountCircleOutlined"));
    await user.click(await findIconButton("Settings"));
    expect(screen.getByLabelText("Nome visualizzato")).toHaveValue("Reception");
  });

  it("fills the visible name when the user arrives after the page, and saves nothing before", async () => {
    let sendUser: () => void = () => undefined;
    const answer = new Promise<void>(resolve => { sendUser = resolve; });
    // without an answer of its own this only delays the one of the backend
    const app = await startApp("/app/settings", { prepare: ({ handlers }) => handlers.unshift(http.get(url("users/current"), () => answer)) });
    const save = await screen.findByRole("button", { name: "Salva" });
    expect(screen.getByLabelText("Nome visualizzato")).toHaveValue("");
    expect(save).toBeDisabled();

    sendUser();
    await waitFor(() => expect(screen.getByLabelText("Nome visualizzato")).toHaveValue("Reception"));
    await app.user.click(save);
    expect(await findMessage("Salvato correttamente!")).toBeInTheDocument();
    expect(bodies(app, "PATCH", "users/current/visible-name")).toEqual([{ visibleName: "Reception" }]);
  });

  it("changes the visible name, or removes it", async () => {
    const { user, api, store } = await openTab("Utente", { prepare: ({ data }) => { data.user.visibleName = undefined; } });
    const field = screen.getByLabelText("Nome visualizzato");
    expect(field).toHaveValue("");

    await user.type(field, "Anna");
    await user.click(screen.getByRole("button", { name: "Salva" }));
    expect(await findMessage("Salvato correttamente!")).toBeInTheDocument();
    expect(store.getState().user.visibleName).toBe("Anna");

    await user.clear(field);
    await user.click(await screen.findByRole("button", { name: "Salva" }));
    await waitFor(() => expect(api.callsTo("PATCH", "users/current/visible-name").map(({ body }) => body))
      .toEqual([{ visibleName: "Anna" }, { visibleName: null }]));
  });

  it("changes the password and clears the new one", async () => {
    const app = await openTab("Utente");
    await app.user.type(screen.getByLabelText("Vecchia password"), "fake-password");
    await app.user.type(screen.getByLabelText("Nuova password"), "new-fake");
    await app.user.type(screen.getByLabelText("Conferma nuova password"), "new-fake");
    await app.user.click(screen.getByRole("button", { name: "Aggiorna password" }));

    expect(await findMessage("La password è stata aggiornata!")).toBeInTheDocument();
    expect(bodies(app, "PATCH", "users/current/password")).toEqual([{ oldPassword: "fake-password", newPassword: "new-fake" }]);
    expect(screen.getByLabelText("Nuova password")).toHaveValue("");
    expect(screen.getByLabelText("Conferma nuova password")).toHaveValue("");
    expect(screen.queryByText("Password non può essere vuota")).not.toBeInTheDocument();
  });

  it("tells when the old password is wrong", async () => {
    const { user } = await openTab("Utente");
    await user.type(screen.getByLabelText("Vecchia password"), "wrong");
    await user.type(screen.getByLabelText("Nuova password"), "new-fake");
    await user.type(screen.getByLabelText("Conferma nuova password"), "new-fake");
    await user.click(screen.getByRole("button", { name: "Aggiorna password" }));
    expect(await findMessage("Vecchia password sbagliata")).toBeInTheDocument();
  });

  it("warns about new passwords that are different or empty", async () => {
    const { user } = await openTab("Utente");
    await user.type(screen.getByLabelText("Nuova password"), "new-fake");
    // nothing is wrong yet
    expect(screen.getByLabelText("Nuova password")).toBeValid();
    expect(screen.queryByText("Le password non coincidono")).not.toBeInTheDocument();
    expect(screen.queryByText("Password non può essere vuota")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Conferma nuova password"), "other");
    expect(screen.getAllByText("Le password non coincidono")).toHaveLength(2);

    await user.clear(screen.getByLabelText("Conferma nuova password"));
    await user.clear(screen.getByLabelText("Nuova password"));
    expect(screen.getByText("Password non può essere vuota")).toBeInTheDocument();
  });

  it("warns about an empty password when the form is sent, without leaving the page", async () => {
    await openTab("Utente");
    const form = screen.getByLabelText("Nuova password").closest("form") as HTMLFormElement;
    // false: the browser does not send the form by itself
    expect(fireEvent.submit(form)).toBe(false);
    expect(await screen.findByText("Password non può essere vuota")).toBeInTheDocument();
    expect(screen.getByLabelText("Nuova password")).toBeInvalid();
  });

  it.each([
    ["an empty password", "", "", "Password non può essere vuota"],
    ["different passwords", "new-fake", "other", "Le password non coincidono"],
    ["a password that is not confirmed", "new-fake", "", "Le password non coincidono"],
  ])("does not send %s", async (_, password, confirmation, message) => {
    const app = await openTab("Utente");
    await app.user.type(screen.getByLabelText("Vecchia password"), "fake-password");
    if (password) await app.user.type(screen.getByLabelText("Nuova password"), password);
    if (confirmation) await app.user.type(screen.getByLabelText("Conferma nuova password"), confirmation);
    await app.user.click(screen.getByRole("button", { name: "Aggiorna password" }));

    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    // a form that was sent would show the spinner instead of the button
    expect(screen.getByRole("button", { name: "Aggiorna password" })).toBeInTheDocument();
    expect(bodies(app, "PATCH", "users/current/password")).toEqual([]);
  });

  it("goes back to the page before", async () => {
    const { user, path } = await startApp("/app/tools");
    await user.click(await findIconButton("AccountCircleOutlined"));
    await user.click(await findIconButton("Settings"));
    expect(path()).toBe("/app/settings");

    await user.click(await findIconButton("ArrowBackOutlined"));
    endTransition(screen.getByText("Impostazioni"));
    await waitFor(() => expect(path()).toBe("/app/tools"));
  });
});

describe("colour of the structure", () => {
  const RED = "#fff8f7";
  /** The background, which phones also use for their own bar. */
  const surface = () => document.querySelector("meta[name=theme-color]")?.getAttribute("content");
  const field = () => screen.getByLabelText("Colore");
  const write = async ({ user }: App, color: string) => {
    await user.clear(field());
    await user.type(field(), color);
  };
  const save = () => screen.getByRole("button", { name: "Salva" });

  it("is the default one, and there is nothing to save", async () => {
    const { store } = await openTab("Struttura");
    expect(field()).toHaveValue("#35692A");
    expect(field()).toBeValid();
    expect(save()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Colore predefinito" })).not.toBeInTheDocument();
    expect(surface()).toBe(defaultSurface());
    expect(store.getState().edits.unsaved).toEqual([]);
  });

  it("is shown while it is written, and saved", async () => {
    const app = await openTab("Struttura");
    await write(app, "a43944");
    await waitFor(() => expect(surface()).toBe(RED));
    expect(screen.getByLabelText("Scegli il colore")).toHaveValue("#a43944");
    expect(window.localStorage.getItem("themeColor")).toBeNull();
    expect(app.store.getState().edits.unsaved).toHaveLength(1);

    await app.user.click(save());
    expect(await findMessage("Salvato correttamente!")).toBeInTheDocument();
    expect(bodies(app, "PATCH", "structures/current/theme")).toEqual([{ color: "#A43944" }]);
    expect(surface()).toBe(RED);
    expect(window.localStorage.getItem("themeColor")).toBe("#A43944");
    expect(app.store.getState().user.previewColor).toBeUndefined();
    expect(app.store.getState().edits.unsaved).toEqual([]);
    expect(save()).toBeDisabled();
  });

  it("can be chosen from the palette of the browser", async () => {
    const app = await openTab("Struttura");
    fireEvent.change(screen.getByLabelText("Scegli il colore"), { target: { value: "#a43944" } });
    expect(field()).toHaveValue("#A43944");
    await waitFor(() => expect(surface()).toBe(RED));
    await app.user.click(save());
    await waitFor(() => expect(bodies(app, "PATCH", "structures/current/theme")).toEqual([{ color: "#A43944" }]));
  });

  it("goes back to the default one", async () => {
    const app = await openTab("Struttura", { prepare: ({ data }) => { data.user.themeColor = "#A43944"; } });
    expect(field()).toHaveValue("#A43944");
    await waitFor(() => expect(surface()).toBe(RED));

    await app.user.click(screen.getByRole("button", { name: "Colore predefinito" }));
    expect(field()).toHaveValue("#35692A");
    await waitFor(() => expect(surface()).toBe(defaultSurface()));

    await app.user.click(save());
    expect(await findMessage("Salvato correttamente!")).toBeInTheDocument();
    expect(bodies(app, "PATCH", "structures/current/theme")).toEqual([{ color: null }]);
    expect(window.localStorage.getItem("themeColor")).toBeNull();
  });

  it("is not saved when it is not a colour", async () => {
    const app = await openTab("Struttura");
    await write(app, "#A4394");
    expect(field()).toBeInvalid();
    expect(screen.getByText("Scrivi un colore come #35692A")).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(surface()).toBe(defaultSurface());
    expect(app.store.getState().edits.unsaved).toHaveLength(1);
  });

  it("is forgotten when the page is left without saving", async () => {
    const app = await openTab("Struttura");
    await write(app, "#A43944");
    await waitFor(() => expect(surface()).toBe(RED));
    await app.user.click(screen.getByRole("tab", { name: "Utente" }));
    await waitFor(() => expect(surface()).toBe(defaultSurface()));
    expect(app.store.getState().edits.unsaved).toEqual([]);
  });

  it("stays as it is written when it is refused", async () => {
    const app = await openTab("Struttura");
    refuse("structures/current/theme");
    await write(app, "#A43944");
    await app.user.click(save());
    expect(await findMessage("Non riuscito")).toBeInTheDocument();
    expect(field()).toHaveValue("#A43944");
    expect(window.localStorage.getItem("themeColor")).toBeNull();
    expect(save()).toBeEnabled();
  });

  it("can not be saved twice, or before the user arrives", async () => {
    const app = await openTab("Struttura");
    hold("structures/current/theme");
    await write(app, "#A43944");
    await app.user.click(save());
    await waitFor(() => expect(screen.queryByRole("button", { name: "Salva" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Colore predefinito" })).not.toBeInTheDocument();
    app.close();

    const next = await startApp("/app/settings", { prepare: () => hold("users/current") });
    hold("users/current");
    await next.user.click(screen.getByRole("tab", { name: "Struttura" }));
    await write(next, "#A43944");
    expect(save()).toBeDisabled();
  });
});

describe("floors", () => {
  it("creates one", async () => {
    const app = await openTab("Struttura");
    await app.user.click(await screen.findByRole("button", { name: "Crea piano" }));
    const create = await dialog();

    await app.user.click(create.getByRole("button", { name: "Crea" }));
    expect(create.getByText("Il nome non può essere vuoto.")).toBeInTheDocument();
    expect(bodies(app, "POST", "floors")).toEqual([]);

    await app.user.type(create.getByLabelText("Nome"), "attico");
    expect(create.queryByText("Il nome non può essere vuoto.")).not.toBeInTheDocument();
    await app.user.keyboard("{Enter}");

    expect(await screen.findByText("Attico")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(bodies(app, "POST", "floors")).toEqual([{ name: "attico" }]);
  });

  it("asks for a name that was deleted again", async () => {
    const app = await openTab("Struttura");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await app.user.click(await screen.findByRole("button", { name: "Crea piano" }));
    const create = await dialog();
    expect(create.getByLabelText("Nome")).toBeValid();

    await app.user.type(create.getByLabelText("Nome"), "a{Backspace}");
    expect(create.getByText("Il nome non può essere vuoto.")).toBeInTheDocument();
    expect(create.getByLabelText("Nome")).toBeInvalid();
    await app.user.click(create.getByRole("button", { name: "Crea" }));
    expect(bodies(app, "POST", "floors")).toEqual([]);
  });

  it("keeps the dialog open when it can not be created", async () => {
    const { user } = await openTab("Struttura");
    refuse("floors");
    await user.click(await screen.findByRole("button", { name: "Crea piano" }));
    await user.type((await dialog()).getByLabelText("Nome"), "attico{Enter}");

    expect(await findMessage("Non riuscito")).toBeInTheDocument();
    expect((await dialog()).getByRole("button", { name: "Crea", hidden: true })).toBeInTheDocument();
  });

  it("does not create one when it is cancelled", async () => {
    const app = await openTab("Struttura");
    await app.user.click(await screen.findByRole("button", { name: "Crea piano" }));
    await app.user.click((await dialog()).getByRole("button", { name: "Cancella" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(bodies(app, "POST", "floors")).toEqual([]);
  });

  it("renames one", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("EditOutlined", block("Piano terra")));
    const field = screen.getByRole("textbox", { name: "Nome" });
    expect(field).toHaveValue("piano terra");

    await app.user.clear(field);
    expect(screen.getByText("Il nome non può essere vuoto.", { selector: ".Mui-error" })).toBeInTheDocument();
    await app.user.keyboard("{Enter}");
    expect(app.api.callsTo("PUT", "floors/1")).toEqual([]);

    await app.user.type(field, "cortile{Enter}");
    expect(await screen.findByText("Cortile")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Nome" })).not.toBeInTheDocument();
    expect(bodies(app, "PUT", "floors/1")).toEqual([{ id: 1, name: "cortile", rooms: [] }]);
  });

  it("forgets a new name when it is cancelled", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("EditOutlined", block("Piano terra")));
    await app.user.type(screen.getByRole("textbox", { name: "Nome" }), " e giardino");
    await app.user.click(button("CloseOutlined"));

    await app.user.click(button("EditOutlined", block("Piano terra")));
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("piano terra");
    expect(app.api.callsTo("PUT", "floors/1")).toEqual([]);
  });

  it("stays open when the new name is refused", async () => {
    const { user } = await openTab("Struttura");
    refuse("floors/1");
    await user.click(button("EditOutlined", block("Piano terra")));
    await user.type(screen.getByRole("textbox", { name: "Nome" }), "x{Enter}");
    expect(await findMessage("Non riuscito")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("piano terrax");
  });

  it("can not be saved twice", async () => {
    const { user } = await openTab("Struttura");
    hold("floors/1");
    await user.click(button("EditOutlined", block("Piano terra")));
    await user.type(screen.getByRole("textbox", { name: "Nome" }), "x{Enter}");
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByTestId("CheckOutlinedIcon")).not.toBeInTheDocument();
  });

  it("can not be deleted twice", async () => {
    const { user } = await openTab("Struttura");
    hold("floors/1");
    await user.click(button("DeleteOutlineOutlined", block("Piano terra")));
    const ask = await dialog();
    await user.click(ask.getByRole("button", { name: "Sì" }));
    expect(await ask.findByRole("progressbar")).toBeInTheDocument();
    expect(ask.queryByRole("button", { name: "Sì" })).not.toBeInTheDocument();
  });

  it("deletes one with its rooms, after asking", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("DeleteOutlineOutlined", block("Piano terra")));
    await app.user.click((await dialog()).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(app.api.callsTo("DELETE", "floors/1")).toEqual([]);

    await app.user.click(button("DeleteOutlineOutlined", block("Piano terra")));
    await app.user.click((await dialog()).getByRole("button", { name: "Sì" }));

    await waitFor(() => expect(screen.queryByText("Piano terra")).not.toBeInTheDocument());
    expect(screen.queryByText("Camera 101")).not.toBeInTheDocument();
    expect(screen.getByText("Camera 201")).toBeInTheDocument();
    expect(app.api.callsTo("DELETE", "floors/1")).toHaveLength(1);
  });

  it("is not deleted while the calendar has unsaved changes", async () => {
    const app = await startApp("/app/table");
    await findTile("Mario Rossi");
    const { unassign } = await import("../../src/redux/tilesSlice");
    app.store.dispatch(unassign({ tileId: "1-1" }));
    await app.user.click(await findIconButton("AccountCircleOutlined"));
    await app.user.click(await findIconButton("Settings"));
    await app.user.click(screen.getByRole("tab", { name: "Struttura" }));

    await app.user.click(button("DeleteOutlineOutlined", block("Piano terra")));
    await app.user.click((await dialog()).getByRole("button", { name: "Sì" }));

    expect(await findMessage("Ci sono le modifiche nel calendario non salvate!")).toBeInTheDocument();
    expect(app.api.callsTo("DELETE", "floors/1")).toEqual([]);
  });
});

describe("rooms", () => {
  const room = (number: string) => screen.getByText(`Camera ${number}`).parentElement?.parentElement as HTMLElement;

  it("creates one", async () => {
    const app = await openTab("Struttura");
    const floor = block("Primo piano");
    await app.user.click(within(floor.parentElement as HTMLElement).getByRole("button", { name: "Crea camera" }));

    await app.user.click(button("CheckOutlined"));
    expect(screen.getByText("Il numero deve essere non vuoto")).toBeInTheDocument();
    expect(screen.getByText("Tipologia della stanza è obbligatoria")).toBeInTheDocument();
    expect(bodies(app, "POST", "rooms")).toEqual([]);

    await app.user.type(screen.getByLabelText("Numero"), "203");
    await app.user.click(screen.getByLabelText("Tipologia"));
    await app.user.click(await screen.findByRole("option", { name: "Suite" }));
    expect(screen.queryByText("Il numero deve essere non vuoto")).not.toBeInTheDocument();
    expect(screen.queryByText("Tipologia della stanza è obbligatoria")).not.toBeInTheDocument();
    await app.user.click(button("CheckOutlined"));

    expect(await screen.findByText("Camera 203")).toBeInTheDocument();
    expect(bodies(app, "POST", "rooms")).toEqual([{ floorId: 2, number: "203", type: "Suite" }]);
    expect(screen.queryByLabelText("Numero")).not.toBeInTheDocument();
    expect(within(floor.parentElement as HTMLElement).getByRole("button", { name: "Crea camera" })).toBeInTheDocument();
  });

  it("asks for a number and a type only once something is wrong", async () => {
    const { user, api } = await openTab("Struttura");
    const floor = within(block("Primo piano").parentElement as HTMLElement);
    await user.click(floor.getByRole("button", { name: "Crea camera" }));
    // the floor itself can not be changed meanwhile
    expect(floor.queryByTestId("EditOutlinedIcon")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Numero")).toBeValid();
    expect(screen.queryByText("Tipologia della stanza è obbligatoria")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Numero"), "2");
    expect(screen.getByLabelText("Numero")).toBeValid();
    await user.click(button("CheckOutlined"));
    expect(screen.getByText("Tipologia della stanza è obbligatoria")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Numero"), "{Backspace}");
    expect(screen.getByText("Il numero deve essere non vuoto")).toBeInTheDocument();
    expect(screen.getByLabelText("Numero")).toBeInvalid();
    expect(api.callsTo("POST", "rooms")).toEqual([]);

    await user.click(button("CloseOutlined"));
    expect(floor.getByRole("button", { name: "Crea camera" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Numero")).not.toBeInTheDocument();
  });

  it.each([["held back", hold], ["refused", refuse]])("keeps the form while a new one is %s", async (_, answer) => {
    const { user } = await openTab("Struttura");
    answer("rooms");
    await user.click(within(block("Primo piano").parentElement as HTMLElement).getByRole("button", { name: "Crea camera" }));
    await user.type(screen.getByLabelText("Numero"), "203");
    await user.click(screen.getByLabelText("Tipologia"));
    await user.click(await screen.findByRole("option", { name: "Suite" }));
    await user.click(button("CheckOutlined"));

    if (answer === hold) {
      expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    } else {
      expect(await findMessage("Non riuscito")).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Numero")).toHaveValue("203");
  });

  it("changes one", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("EditOutlined", room("101")));
    const number = screen.getByLabelText("Numero");

    await app.user.clear(number);
    expect(screen.getByText("Il numero non può essere vuoto")).toBeInTheDocument();
    await app.user.click(button("CheckOutlined"));
    expect(app.api.callsTo("PUT", "rooms/1")).toEqual([]);

    await app.user.type(number, "110");
    await app.user.click(screen.getByLabelText("Tipologia"));
    await app.user.click(await screen.findByRole("option", { name: "Suite" }));
    await app.user.click(button("CheckOutlined"));

    expect(await screen.findByText("Camera 110")).toBeInTheDocument();
    expect(bodies(app, "PUT", "rooms/1")).toEqual([{ id: 1, floorId: 1, number: "110", type: "Suite" }]);
  });

  it("keeps the form when a change is refused", async () => {
    const { user } = await openTab("Struttura");
    refuse("rooms/1");
    await user.click(button("EditOutlined", room("101")));
    expect(screen.getByLabelText("Numero")).toBeValid();
    await user.type(screen.getByLabelText("Numero"), "0");
    await user.click(button("CheckOutlined"));
    expect(await findMessage("Non riuscito")).toBeInTheDocument();
    expect(screen.getByLabelText("Numero")).toHaveValue("1010");
  });

  it("can not be saved or deleted twice", async () => {
    const { user } = await openTab("Struttura");
    hold("rooms/:id");
    await user.click(button("EditOutlined", room("101")));
    await user.click(button("CheckOutlined"));
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByTestId("CheckOutlinedIcon")).not.toBeInTheDocument();

    await user.click(button("DeleteOutlineOutlined", room("102")));
    const ask = await dialog();
    await user.click(ask.getByRole("button", { name: "Sì" }));
    expect(await ask.findByRole("progressbar")).toBeInTheDocument();
  });

  it("shows its type with a capital letter", async () => {
    await openTab("Struttura", { prepare: ({ data }) => { data.floors[0].rooms[0].type = "monolocale"; } });
    expect(within(room("101").parentElement as HTMLElement).getByText("Monolocale")).toBeInTheDocument();
  });

  it("is not deleted when the answer is no", async () => {
    const { user, api } = await openTab("Struttura");
    await user.click(button("DeleteOutlineOutlined", room("102")));
    await user.click((await dialog()).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Camera 102")).toBeInTheDocument();
    expect(api.callsTo("DELETE", "rooms/2")).toEqual([]);
  });

  it("leaves one as it was", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("EditOutlined", room("101")));
    await app.user.click(button("CloseOutlined"));
    expect(await screen.findByText("Camera 101")).toBeInTheDocument();
    expect(app.api.callsTo("PUT", "rooms/1")).toEqual([]);
  });

  it("deletes one, after asking", async () => {
    const app = await openTab("Struttura");
    await app.user.click(button("DeleteOutlineOutlined", room("102")));
    const ask = await dialog();
    expect(ask.getByText("Rimuovere la camera?")).toBeInTheDocument();
    await app.user.click(ask.getByRole("button", { name: "Sì" }));

    await waitFor(() => expect(screen.queryByText("Camera 102")).not.toBeInTheDocument());
    expect(app.api.callsTo("DELETE", "rooms/2")).toHaveLength(1);
    expect(screen.getByText("Camera 101")).toBeInTheDocument();
  });
});

describe("keys of the services", () => {
  const fields: [string, string, string][] = [
    ["iperbookingHotel", "fake-hotel", "h"],
    ["iperbookingUsername", "fake-iperbooking-user", "u"],
    ["iperbookingPassword", "fake-iperbooking-password", "p"],
    ["asUsername", "fake-police-user", "au"],
    ["asPassword", "fake-police-password", "ap"],
    ["asWsKey", "fake-police-key", "ak"],
    ["c59Username", "fake-istat-user", "cu"],
    ["c59Password", "fake-istat-password", "cp"],
  ];
  const field = (id: string) => document.getElementById(id) as HTMLInputElement;

  it("are empty until they arrive", async () => {
    const { user } = await openTab("Utente");
    hold("structures/current/api-keys");
    await user.click(screen.getByRole("tab", { name: "Chiavi API" }));
    for (const [id] of fields) {
      expect(field(id)).toHaveValue("");
    }
    expect(field("c59Struttura")).toHaveValue(0);
    // only the chosen tab is there
    expect(screen.queryByLabelText("Nome visualizzato")).not.toBeInTheDocument();
  });

  it("are not saved when the question is closed", async () => {
    const { user, api } = await openTab("Chiavi API");
    await waitFor(() => expect(field("iperbookingHotel")).toHaveValue("fake-hotel"));
    await user.click(screen.getByRole("button", { name: "Salva modifiche" }));
    await dialog();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.callsTo("PATCH", "structures/current/api-keys")).toEqual([]);
  });

  it("are shown, and saved after asking", async () => {
    const app = await openTab("Chiavi API");
    await waitFor(() => expect(field("iperbookingHotel")).toHaveValue("fake-hotel"));
    for (const [id, value] of fields) {
      expect(field(id)).toHaveValue(value);
    }
    expect(field("c59Struttura")).toHaveValue(1234);

    for (const [id, , value] of fields) {
      await app.user.clear(field(id));
      await app.user.type(field(id), value);
    }
    await app.user.type(field("c59Struttura"), "5");

    await app.user.click(screen.getByRole("button", { name: "Salva modifiche" }));
    await app.user.click((await dialog()).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(app.api.callsTo("PATCH", "structures/current/api-keys")).toEqual([]);

    await app.user.click(screen.getByRole("button", { name: "Salva modifiche" }));
    await app.user.click((await dialog()).getByRole("button", { name: "Sì" }));

    await waitFor(() => expect(bodies(app, "PATCH", "structures/current/api-keys")).toEqual([{
      iperbookingHotel: "h", iperbookingUsername: "u", iperbookingPassword: "p",
      asUtente: "au", asPassword: "ap", asWsKey: "ak",
      c59Struttura: 12345, c59Username: "cu", c59Password: "cp",
    }]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // and asked again, to show what was saved
    await waitFor(() => expect(app.api.callsTo("GET", "structures/current/api-keys")).toHaveLength(2));
  });
});
