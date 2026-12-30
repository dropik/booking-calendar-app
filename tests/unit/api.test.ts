import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeApi, delay, http, HttpResponse, url, type FakeApi } from "../fake-api";
import { trackRedirects } from "../redirects";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(() => server.close());

let fake: FakeApi;

/** A new store, as after loading the page. */
async function load({ loggedIn = true } = {}) {
  vi.resetModules();
  if (loggedIn) {
    window.localStorage.setItem("accessToken", fake.tokens.accessToken);
    window.localStorage.setItem("refreshToken", fake.tokens.refreshToken);
  }
  const { store } = await import("../../src/redux/store");
  const { api } = await import("../../src/api");
  return { store, endpoints: api.endpoints, message: () => store.getState().snackbarMessage };
}

beforeEach(() => {
  fake = createFakeApi();
  server.use(...fake.handlers);
});

afterEach(() => {
  server.resetHandlers();
  window.localStorage.clear();
});

describe("requests", () => {
  const period = { from: "2027-03-10", to: "2027-03-20" };
  const floor = { id: 1, name: "Terra", rooms: [] };
  const room = { id: 1, floorId: 1, number: "110", type: "Singola" };

  it.each([
    ["getCurrentUser", null, "GET", "users/current"],
    ["getStructureApiKeys", null, "GET", "structures/current/api-keys"],
    ["getBookings", period, "GET", "bookings?from=2027-03-10&to=2027-03-20"],
    ["getBookingsByName", { ...period, name: "ros" }, "GET", "bookings/by-name?name=ros&from=2027-03-10&to=2027-03-20"],
    ["getBooking", { bookingId: "1", from: "2027-03-10" }, "GET", "bookings/1?from=2027-03-10"],
    ["getClientsByTile", { bookingId: "1", tileId: "1-1" }, "GET", "clients/by-tile?bookingId=1&tileId=1-1"],
    ["getClientsByQuery", { ...period, query: "ros" }, "GET", "clients/by-query?query=ros&from=2027-03-10&to=2027-03-20"],
    ["getProvinces", null, "GET", "police/provinces"],
    ["getCityTax", period, "GET", "city-tax?from=2027-03-10&to=2027-03-20"],
    ["getIstatMovements", null, "GET", "istat/movements"],
    ["getCountries", null, "GET", "istat/countries"],
    ["updateVisibleName", { visibleName: "Anna" }, "PATCH", "users/current/visible-name"],
    ["updatePassword", { oldPassword: "a", newPassword: "b" }, "PATCH", "users/current/password"],
    ["updateApiKeys", { asUser: "x" }, "PATCH", "structures/current/api-keys"],
    ["postFloor", { name: "Attico" }, "POST", "floors"],
    ["putFloor", floor, "PUT", "floors/1"],
    ["deleteFloor", 1, "DELETE", "floors/1"],
    ["postRoom", { floorId: 1, number: "110", type: "Singola" }, "POST", "rooms"],
    ["putRoom", room, "PUT", "rooms/1"],
    ["deleteRoom", 1, "DELETE", "rooms/1"],
    ["postAssignments", { colors: { 1: "booking2" }, rooms: { "1-1": null } }, "POST", "assignments"],
    ["postPoliceRicevuta", { date: "2027-03-10" }, "POST", "police"],
    ["postIstat", { date: "2027-03-10", movements: [] }, "POST", "istat/movements"],
  ] as const)("%s", async (name, request, method, path) => {
    const { store, endpoints } = await load();

    await store.dispatch(endpoints[name].initiate(request as never) as never);

    expect(fake.calls).toEqual([{
      method, path, authorization: "Bearer access-1",
      // what reads or deletes has everything in its path
      ...(!["GET", "DELETE"].includes(method) && { body: request }),
    }]);
  });

  it("signs in without a token", async () => {
    const { store, endpoints } = await load({ loggedIn: false });
    const { username, password } = fake.data.user;

    await store.dispatch(endpoints.postAuthToken.initiate({ username, password }));

    expect(fake.calls).toEqual([{ method: "POST", path: "auth/token", authorization: null, body: { username, password } }]);
    expect(store.getState().auth).toEqual(fake.tokens);
  });

  it("asks for the keys again after they change", async () => {
    const { store, endpoints } = await load();
    await store.dispatch(endpoints.getStructureApiKeys.initiate(null));
    await store.dispatch(endpoints.updateApiKeys.initiate({ asUser: "new" } as never));

    await vi.waitFor(() => expect(fake.callsTo("GET", "structures/current/api-keys")).toHaveLength(2));
  });
});

describe("an old access token", () => {
  it("is refreshed once, and every request is repeated", async () => {
    const { store, endpoints, message } = await load();
    fake.expireAccessToken();
    // the others arrive while the token is being refreshed
    server.use(http.post(url("auth/refresh"), async () => { await delay(50); }));

    const results = await Promise.all([
      store.dispatch(endpoints.getCountries.initiate(null)),
      store.dispatch(endpoints.getProvinces.initiate(null)),
      store.dispatch(endpoints.getIstatMovements.initiate(null)),
    ]);

    expect(results.map(({ isSuccess }) => isSuccess)).toEqual([true, true, true]);
    expect(fake.callsTo("POST", "auth/refresh")).toEqual([expect.objectContaining({
      body: { accessToken: "access-1", refreshToken: "refresh-1" },
    })]);
    expect(store.getState().auth).toEqual({ accessToken: "access-2", refreshToken: "refresh-2" });
    expect(message().show).toBe(false);
  });

  it("holds back new requests until it is refreshed", async () => {
    const { store, endpoints } = await load();
    fake.expireAccessToken();
    server.use(http.post(url("auth/refresh"), async () => { await delay(50); }));

    const first = store.dispatch(endpoints.getCountries.initiate(null));
    await vi.waitFor(() => expect(fake.callsTo("POST", "auth/refresh")).toHaveLength(1));
    await Promise.all([first, store.dispatch(endpoints.getProvinces.initiate(null))]);

    expect(fake.callsTo("GET", "police/provinces").map(({ authorization }) => authorization)).toEqual(["Bearer access-2"]);
  });

  it("leads to the login when it can not be refreshed", async () => {
    const redirects = trackRedirects();
    const { store, endpoints, message } = await load();
    fake.expireSession();

    await store.dispatch(endpoints.getCountries.initiate(null));

    expect(redirects).toEqual(["href: /login"]);
    expect(message().show).toBe(false);
  });

  it("leads to the login when the new one is refused too", async () => {
    const redirects = trackRedirects();
    const { store, endpoints } = await load();
    server.use(http.get(url("istat/countries"), () => new HttpResponse(null, { status: 401 })));

    // not awaited: this request never ends, as it waits for the refresh that it is part of
    void store.dispatch(endpoints.getCountries.initiate(null));

    await vi.waitFor(() => expect(redirects).toEqual(["href: /login"]));
    expect(fake.callsTo("POST", "auth/refresh")).toHaveLength(1);
  });

  it("is not refreshed when the password is wrong", async () => {
    const redirects = trackRedirects();
    const { store, endpoints, message } = await load({ loggedIn: false });

    const { error } = await store.dispatch(endpoints.postAuthToken.initiate({ username: "x", password: "y" })) as { error: object };

    expect(error).toMatchObject({ status: 401 });
    expect(fake.calls).toHaveLength(1);
    expect(redirects).toEqual([]);
    expect(message().show).toBe(false);
  });
});

describe("errors", () => {
  it.each([
    [403, null, "Accesso negato"],
    [408, null, "Errore di connessione"],
    [400, { message: "Dati sbagliati" }, "Dati sbagliati"],
    [500, { message: null }, "Server error"],
    [500, { error: "x" }, "Server error"],
    [500, "message", "Server error"],
    [500, null, "Server error"],
  ])("status %i with %j shows a message", async (status, body, text) => {
    const { store, endpoints, message } = await load();
    server.use(http.get(url("istat/countries"), () => body ? HttpResponse.json(body, { status }) : new HttpResponse(null, { status })));

    const { error } = await store.dispatch(endpoints.getCountries.initiate(null));

    expect(error).toMatchObject({ status });
    expect(message()).toEqual({ show: true, message: { type: "error", message: text } });
    expect(fake.callsTo("POST", "auth/refresh")).toEqual([]);
  });

  it("shows no message when all is well", async () => {
    const { store, endpoints, message } = await load();
    await store.dispatch(endpoints.getCountries.initiate(null));
    expect(message().show).toBe(false);
  });
});
