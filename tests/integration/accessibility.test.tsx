import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { findIconButton, findTile, startApp } from "./app";

const ROLES = ["button", "link", "combobox", "tab", "menuitem", "textbox", "spinbutton"];

/** What a screen reader could only call "button", and so on. */
function nameless(): string[] {
  return ROLES.flatMap(role => screen.queryAllByRole(role, { name: name => name.trim() === "" }))
    .map(element => element.innerHTML.match(/data-testid="(\w+)"/)?.[1] ?? element.outerHTML.slice(0, 200));
}

describe("every control has a name", () => {
  it.each([
    ["/app/table", "Piano Terra"],
    ["/app/bookings", "Mario Rossi"],
    ["/app/tools", "Esporta dati"],
    ["/app/tools/istat", "Germania"],
    ["/app/settings", "Impostazioni"],
  ])("on %s", async (address, text) => {
    await startApp(address);
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    await findIconButton("Menu");
    expect(nameless()).toEqual([]);
  });

  it("on the page of the clients", async () => {
    const { user } = await startApp("/app/clients");
    await user.type(screen.getByPlaceholderText("Cerca cliente"), "rossi");
    expect(await screen.findByRole("button", { name: "Dettagli di Mario Rossi" })).toHaveAttribute("aria-expanded", "false");
    await user.click(screen.getByRole("button", { name: "Dettagli di Mario Rossi" }));
    expect(screen.getByRole("button", { name: "Dettagli di Mario Rossi" })).toHaveAttribute("aria-expanded", "true");
    expect(nameless()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Cancella ricerca" }));
    expect(screen.getByPlaceholderText("Cerca cliente")).toHaveValue("");
  });

  it("in the drawer, the user menu and the menu of a tile", async () => {
    const { user } = await startApp("/app/table");
    await user.click(await screen.findByRole("button", { name: "Apri menu" }));
    expect(await screen.findByRole("button", { name: "Chiudi menu" })).toBeInTheDocument();
    expect(nameless()).toEqual([]);

    await user.click(await screen.findByRole("button", { name: "Utente" }));
    expect(await screen.findByRole("button", { name: "Impostazioni" })).toBeInTheDocument();
    expect(nameless()).toEqual([]);
    await user.keyboard("{Escape}");

    await user.pointer({ target: await findTile("Mario Rossi"), keys: "[MouseRight]" });
    await user.hover(await screen.findByRole("menuitem", { name: "Assegna colore" }));
    expect(await screen.findByRole("button", { name: "Colore 8", hidden: true })).toBeInTheDocument();
    expect(nameless()).toEqual([]);
  });

  it("while something is not saved", async () => {
    const { user } = await startApp("/app/table");
    await user.pointer({ target: await findTile("Mario Rossi"), keys: "[MouseRight]" });
    await user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    expect(await screen.findByRole("button", { name: "Salva modifiche" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annulla modifiche" })).toBeInTheDocument();
    expect(nameless()).toEqual([]);
  });

  it("while the structure is edited", async () => {
    const { user } = await startApp("/app/settings");
    await user.click(await screen.findByRole("tab", { name: "Struttura" }));
    await user.click(await screen.findByRole("button", { name: "Modifica Piano terra" }));
    await user.click(await screen.findByRole("button", { name: "Modifica camera 201" }));
    expect(screen.getAllByRole("button", { name: "Conferma" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Annulla" })).toHaveLength(2);
    expect(nameless()).toEqual([]);
  });
});

describe("while a dialog is open", () => {
  it("reads a message that appears", async () => {
    const { user, store } = await startApp("/app/tools/istat");
    await user.click((await screen.findAllByRole("button", { name: /^Aggiungi targa/ }))[0]);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    act(() => { store.dispatch({ type: "connectionError/show", payload: { type: "error", message: "Non riuscito" } }); });

    // only what is not hidden from screen readers is found
    expect(within(await screen.findByRole("alert")).getByText("Non riuscito")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Chiudi messaggio" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reads the choices of a field", async () => {
    const { user } = await startApp("/app/tools/istat");
    await user.click((await screen.findAllByRole("button", { name: /^Aggiungi targa/ }))[0]);
    await user.click(await screen.findByRole("combobox", { name: "Targa" }));
    expect((await screen.findAllByRole("option")).length).toBeGreaterThan(0);
  });
});
