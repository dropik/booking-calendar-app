import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { delay, http, HttpResponse, url } from "../fake-api";
import { findIconButton, findMessage, findTile, hold, server, startApp } from "./app";

const storedTokens = () => [window.localStorage.getItem("accessToken"), window.localStorage.getItem("refreshToken")];

describe("login", () => {
  async function logIn(user: Awaited<ReturnType<typeof startApp>>["user"], password = "fake-password") {
    await user.type(screen.getByLabelText("Username"), "reception");
    await user.type(screen.getByLabelText("Password"), password);
    await user.click(screen.getByRole("button", { name: "Log-in" }));
  }

  it("greets the user, then opens the calendar", async () => {
    const { user, api, path } = await startApp("/", { loggedIn: false });
    expect(path()).toBe("/login");

    await logIn(user);

    expect(await screen.findByText("Ciao, Reception!")).toBeInTheDocument();
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
    expect(api.callsTo("POST", "auth/token")).toEqual([
      expect.objectContaining({ body: { username: "reception", password: "fake-password" }, authorization: null })
    ]);
    await waitFor(() => expect(path()).toBe("/app/table"));
    expect(await findTile("Mario Rossi")).toBeInTheDocument();
    expect(storedTokens()).toEqual(["access-1", "refresh-1"]);
  });

  it("has the colour of the structure that was used before", async () => {
    const surface = () => document.querySelector("meta[name=theme-color]")?.getAttribute("content");
    window.localStorage.setItem("themeColor", "#A43944");
    const { close } = await startApp("/login", { loggedIn: false });
    expect(surface()).toBe("#fff8f7");
    close();

    window.localStorage.setItem("themeColor", "broken");
    await startApp("/login", { loggedIn: false });
    expect(surface()).toMatch(/^#/);
    expect(surface()).not.toBe("#fff8f7");
  });

  it("takes the colour of the structure when the user arrives", async () => {
    const surface = () => document.querySelector("meta[name=theme-color]")?.getAttribute("content");
    const { user, path } = await startApp("/login", { loggedIn: false, prepare: ({ data }) => { data.user.themeColor = "#A43944"; } });
    expect(surface()).not.toBe("#fff8f7");
    await logIn(user);
    await waitFor(() => expect(surface()).toBe("#fff8f7"));
    // otherwise it would open during the next test
    await waitFor(() => expect(path()).toBe("/app/table"));
  });

  it("greets by username when there is no visible name", async () => {
    const { user, path } = await startApp("/login", { loggedIn: false, prepare: ({ data }) => { data.user.visibleName = undefined; } });
    await logIn(user);
    expect(await screen.findByText("Ciao, reception!")).toBeInTheDocument();
    // otherwise it would open during the next test
    await waitFor(() => expect(path()).toBe("/app/table"));
  });

  it("refuses a wrong password, and lets try again", async () => {
    const { user, api, path, redirects } = await startApp("/login", { loggedIn: false });
    await logIn(user, "wrong");

    expect(await screen.findByText("Username o password sbagliati")).toBeInTheDocument();
    expect(api.callsTo("POST", "auth/refresh")).toEqual([]);
    expect(redirects).toEqual([]);
    // long enough to be sure that the calendar does not open
    await delay(1100);
    expect(path()).toBe("/login");

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "fake-password{Enter}");
    expect(await screen.findByText("Ciao, Reception!")).toBeInTheDocument();
    await waitFor(() => expect(path()).toBe("/app/table"));
  });

  it("can not be sent twice, and does not leave the page", async () => {
    const { user } = await startApp("/login", { loggedIn: false });
    hold("auth/token");
    await logIn(user);
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log-in" })).not.toBeInTheDocument();
    // false: the browser does not send the form by itself
    expect(fireEvent.submit(screen.getByLabelText("Username").closest("form") as HTMLFormElement)).toBe(false);
  });

  it.each(["accessToken", "refreshToken"])("asks to log in when only the %s was kept", async (name) => {
    const { path } = await startApp("/", { loggedIn: false, prepare: () => window.localStorage.setItem(name, "x") });
    expect(path()).toBe("/login");
  });

  it("goes straight to the calendar when already logged in", async () => {
    const { path } = await startApp("/");
    expect(path()).toBe("/app/table");
  });

  it("logs out from the user menu", async () => {
    const { user, redirects } = await startApp("/app/tools");
    await user.click(await findIconButton("AccountCircleOutlined"));
    expect(await screen.findByText("Hotel di Prova")).toBeInTheDocument();
    expect(screen.getByText("Reception")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Logout" }));

    expect(redirects).toEqual(["href: /login"]);
    expect(storedTokens()).toEqual(["", ""]);
  });
});

describe("expired access token", () => {
  it("is refreshed once for all the requests that need it", async () => {
    const { api, redirects } = await startApp("/app/table", { prepare: api => api.expireAccessToken() });

    expect(await findTile("Mario Rossi")).toBeInTheDocument();
    expect(screen.getByText("Piano Terra")).toBeInTheDocument();
    expect(api.callsTo("POST", "auth/refresh")).toEqual([
      expect.objectContaining({ body: { accessToken: "access-1", refreshToken: "refresh-1" } })
    ]);
    for (const path of ["users/current", "bookings"]) {
      expect(api.callsTo("GET", path).map(call => call.authorization)).toEqual(["Bearer access-1", "Bearer access-2"]);
    }
    expect(storedTokens()).toEqual(["access-2", "refresh-2"]);
    expect(redirects).toEqual([]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("holds back new requests until it is refreshed", async () => {
    const { user, api } = await startApp("/app/clients");
    await findIconButton("AccountCircleOutlined");

    api.expireAccessToken();
    server.use(http.post(url("auth/refresh"), async () => { await delay(300); }));
    const search = screen.getByPlaceholderText("Cerca cliente");
    await user.type(search, "r");
    await waitFor(() => expect(api.callsTo("POST", "auth/refresh")).toHaveLength(1));
    await user.type(search, "ossi");

    expect(await screen.findByText("Mario Rossi")).toBeInTheDocument();
    expect(api.callsTo("GET", "clients/by-query").filter(call => call.path.includes("query=rossi")).map(call => call.authorization))
      .toEqual(["Bearer access-2"]);
  });

  it("sends to the login when it can not be refreshed", async () => {
    const { redirects } = await startApp("/app/tools", { prepare: api => api.expireSession() });
    await waitFor(() => expect(redirects).toContain("href: /login"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends to the login when the new token is refused too", async () => {
    const { api, redirects } = await startApp("/app/tools", {
      prepare: () => server.use(http.get(url("users/current"), () => new HttpResponse(null, { status: 401 })))
    });
    server.use(http.get(url("users/current"), () => new HttpResponse(null, { status: 401 })));
    api.expireAccessToken();

    await waitFor(() => expect(redirects).toContain("href: /login"));
  });

  it("answers every request when the new token is refused too", async () => {
    const { store } = await startApp("/app/tools");
    const { api: requests } = await import("../../src/api");
    server.use(...["users/current", "city-tax"].map(path => http.get(url(path), () => new HttpResponse(null, { status: 401 }))));

    const results = await act(() => Promise.race([
      Promise.all([
        store.dispatch(requests.endpoints.getCurrentUser.initiate(null, { forceRefetch: true })),
        store.dispatch(requests.endpoints.getCityTax.initiate({ from: "2027-03-01", to: "2027-03-31" })),
      ]),
      delay(2000),
    ]));

    expect(results).toEqual([expect.objectContaining({ isError: true }), expect.objectContaining({ isError: true })]);
  });

  it("shows the error of a request that waited for the new token", async () => {
    const { store } = await startApp("/app/tools");
    const { api: requests } = await import("../../src/api");
    let calls = 0;
    server.use(
      http.post(url("auth/refresh"), async () => { await delay(300); }),
      http.get(url("users/current"), () => new HttpResponse(null, { status: 401 }), { once: true }),
      http.get(url("city-tax"), () => calls++ === 0
        ? new HttpResponse(null, { status: 401 })
        : HttpResponse.json({ message: "Il servizio non risponde" }, { status: 400 })),
    );
    await act(() => Promise.all([
      store.dispatch(requests.endpoints.getCurrentUser.initiate(null, { forceRefetch: true })),
      store.dispatch(requests.endpoints.getCityTax.initiate({ from: "2027-03-01", to: "2027-03-31" })),
    ]));
    expect(await findMessage("Il servizio non risponde")).toBeInTheDocument();
  });
});

describe("errors of the API", () => {
  it.each([
    [403, null, "Accesso negato"],
    [408, null, "Errore di connessione"],
    [400, { message: "Il servizio non risponde" }, "Il servizio non risponde"],
    [500, { message: null }, "Server error"],
    [500, { error: "x" }, "Server error"],
    [500, null, "Server error"],
  ])("shows a message for status %i with %j", async (status, body, message) => {
    const { user } = await startApp("/app/tools");
    server.use(http.get(url("city-tax"), () => body ? HttpResponse.json(body, { status }) : new HttpResponse(null, { status })));

    await user.click(screen.getByRole("button", { name: "Calcola" }));

    expect(await findMessage(message)).toBeInTheDocument();
  });

  it("shows a message when the API can not be reached, until it is closed", async () => {
    const { user } = await startApp("/app/tools");
    server.use(http.get(url("city-tax"), () => HttpResponse.error()));

    await user.click(screen.getByRole("button", { name: "Calcola" }));
    expect(await findMessage("Server error")).toBeInTheDocument();
    // longer than other messages stay
    await delay(3500);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(await findIconButton("CloseOutlined"));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});

describe("messages", () => {
  it("disappear after a while and can not be closed, unless they are errors", async () => {
    const { store } = await startApp("/app/tools");
    act(() => { store.dispatch({ type: "connectionError/show", payload: { type: "info", message: "Fatto" } }); });
    expect(await findMessage("Fatto")).toBeInTheDocument();
    expect(screen.queryByTestId("CloseOutlinedIcon")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument(), { timeout: 5000 });
  });

  it("speak of the server when nothing else is known", async () => {
    const { store } = await startApp("/app/tools");
    act(() => { store.dispatch({ type: "connectionError/show", payload: { type: "error" } }); });
    expect(await findMessage("Server error!")).toBeInTheDocument();
  });
});

describe("navigation", () => {
  beforeEach(() => window.localStorage.clear());

  it("opens and closes the drawer, which leads to every page", async () => {
    const { user, path, store } = await startApp("/app/table");
    await user.click(await findIconButton("Menu"));
    expect(store.getState().drawer.open).toBe(true);
    expect(await screen.findByText("0.0.0-test")).toBeInTheDocument();

    for (const [name, address, title] of [
      ["Trova prenotazione", "/app/bookings", "Prenotazioni"],
      ["Strumenti", "/app/tools", "Esporta dati"],
      ["Trova cliente", "/app/clients", "Clienti"],
      ["Calendario", "/app/table", "Non Assegnati"],
    ]) {
      await user.click(screen.getByText(name));
      expect(path()).toBe(address);
      expect(await screen.findByText(title)).toBeInTheDocument();
    }

    await user.click(await findIconButton("MenuOpenOutlined"));
    expect(store.getState().drawer.open).toBe(false);
  });

  it("opens the settings from the user menu", async () => {
    const { user, path } = await startApp("/app/tools", { prepare: ({ data }) => { data.user.visibleName = undefined; } });
    await user.click(await findIconButton("AccountCircleOutlined"));
    expect(await screen.findByText("reception")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("reception")).not.toBeInTheDocument());

    await user.click(await findIconButton("AccountCircleOutlined"));
    await user.click(await findIconButton("Settings"));
    expect(path()).toBe("/app/settings");
  });

  it("starts every page from its top", async () => {
    const { user, store } = await startApp("/app/tools");
    act(() => { store.dispatch({ type: "scroll/set", payload: { top: 50 } }); });
    await user.click(await screen.findByText("Trova cliente"));
    expect(store.getState().scroll.top).toBe(0);
  });

  it.each([
    ["/app/table", "Calendario"],
    ["/app/bookings", "Trova prenotazione"],
    ["/app/bookings/2027-03-16/10", "Trova prenotazione"],
    ["/app/tools", "Strumenti"],
    ["/app/tools/istat", "Strumenti"],
    ["/app/clients", "Trova cliente"],
  ])("marks the page of %s", async (address, name) => {
    await startApp(address);
    await screen.findAllByText(name);
    expect([...document.querySelectorAll("a[aria-current=page]")].map(link => link.textContent)).toEqual([name]);
  });
});

describe("the window", () => {
  it("tells the app when its size or its position changes", async () => {
    const { store } = await startApp("/app/table");
    const before = store.getState().layout.adjustLayoutRequestId;
    fireEvent(window, new Event("resize"));
    expect(store.getState().layout.adjustLayoutRequestId).not.toBe(before);

    store.dispatch({ type: "scroll/set", payload: { top: 50 } });
    fireEvent.scroll(window);
    // jsdom never scrolls
    expect(store.getState().scroll.top).toBe(0);
  });
});
