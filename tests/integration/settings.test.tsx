import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { endTransition, findIconButton, findMessage, findTile, iconButton, startApp, type App } from "./app";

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
const dialog = async () => within(await screen.findByRole("dialog"));

describe("user", () => {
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
    await user.type(screen.getByLabelText("Conferma nuova password"), "other");
    expect(screen.getAllByText("Le password non coincidono")).toHaveLength(2);

    await user.clear(screen.getByLabelText("Conferma nuova password"));
    await user.clear(screen.getByLabelText("Nuova password"));
    expect(screen.getByText("Password non può essere vuota")).toBeInTheDocument();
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
    expect(bodies(app, "PUT", "floors/1")).toEqual([{ id: 1, name: "cortile", rooms: [] }]);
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
    // and asked again, to show what was saved
    await waitFor(() => expect(app.api.callsTo("GET", "structures/current/api-keys")).toHaveLength(2));
  });
});
