import { http, HttpResponse, type AnyHandler } from "msw";

import type { Floor, Room, TokenResponse } from "../../src/api";
import { createData, type FakeBooking, type FakeData } from "./data";

export { http, HttpResponse, delay } from "msw";
export * from "./data";

export type Call = {
  method: string,
  /** without the "/api/v1/" prefix, with the query string */
  path: string,
  body?: unknown,
  authorization: string | null,
};

export type FakeApi = {
  data: FakeData,
  /** every request received, in order */
  calls: Call[],
  /** the tokens accepted at this moment */
  tokens: TokenResponse,
  handlers: AnyHandler[],
  /** what the backend does when the access token gets old: the one in use is refused, refreshing it is allowed */
  expireAccessToken: () => void,
  /** as above, but refreshing is refused too */
  expireSession: () => void,
  callsTo: (method: string, path: string) => Call[],
};

/** Pattern matching a path of the API at any host. */
export function url(path: string): string {
  return `*/api/v1/${path}`;
}

/**
 * Stands in for the backend. Routes, status codes and shapes follow the controllers and models of booking-calendar-api:
 * fields without a value are left out instead of being null. Changes are kept until the next createFakeApi().
 */
export function createFakeApi(): FakeApi {
  const data = createData();
  const calls: Call[] = [];
  let generation = 1;
  let nextId = 100;

  const api: FakeApi = {
    data,
    calls,
    tokens: tokensOf(generation),
    handlers: [],
    expireAccessToken: () => {
      api.tokens = { ...api.tokens, accessToken: `expired-${generation}` };
    },
    expireSession: () => {
      api.tokens = { accessToken: "none", refreshToken: "none" };
    },
    callsTo: (method, path) => calls.filter(call => call.method === method && call.path.split("?")[0] === path),
  };

  function protect(respond: (request: { params: Record<string, string>, query: URLSearchParams, body: never }) => Response) {
    return ({ request, params }: { request: Request, params: Record<string, unknown> }) => {
      if (request.headers.get("Authorization") !== `Bearer ${api.tokens.accessToken}`) {
        return new HttpResponse(null, { status: 401 });
      }
      const call = calls[calls.length - 1];
      return respond({ params: params as Record<string, string>, query: new URL(request.url).searchParams, body: call.body as never });
    };
  }

  const ok = () => new HttpResponse(null, { status: 200 });
  const json = (body: unknown) => HttpResponse.json(body as never);
  const notFound = () => HttpResponse.json({ message: "Not found" }, { status: 404 });
  const rooms = () => data.floors.flatMap(floor => floor.rooms);

  api.handlers = [
    // only takes note of the request: without an answer the next handler is asked
    http.all(url("*"), async ({ request }) => {
      const { pathname, search } = new URL(request.url);
      const text = await request.clone().text();
      calls.push({
        method: request.method,
        path: `${pathname.split("/api/v1/")[1]}${search}`,
        ...(text !== "" && { body: JSON.parse(text) }),
        authorization: request.headers.get("Authorization"),
      });
    }),

    http.post(url("auth/token"), async ({ request }) => {
      const { username, password } = await request.json() as { username: string, password: string };
      return username === data.user.username && password === data.user.password
        ? HttpResponse.json(api.tokens)
        : new HttpResponse(null, { status: 401 });
    }),
    http.post(url("auth/refresh"), async ({ request }) => {
      const { refreshToken } = await request.json() as TokenResponse;
      if (refreshToken !== api.tokens.refreshToken) {
        return new HttpResponse(null, { status: 401 });
      }
      api.tokens = tokensOf(++generation);
      return HttpResponse.json(api.tokens);
    }),

    http.get(url("users/current"), protect(() => json({
      username: data.user.username,
      visibleName: data.user.visibleName,
      structure: data.user.structure,
      themeColor: data.user.themeColor,
      roomTypes: data.roomTypes,
      roomRates: data.roomRates,
      floors: data.floors,
    }))),
    http.patch(url("users/current/visible-name"), protect(({ body }: { body: { visibleName: string | null } }) => {
      data.user.visibleName = body.visibleName ?? undefined;
      return ok();
    })),
    http.patch(url("users/current/password"), protect(({ body }: { body: { oldPassword: string, newPassword: string } }) => {
      if (body.oldPassword !== data.user.password) {
        return HttpResponse.json({ message: "Vecchia password sbagliata" }, { status: 400 });
      }
      data.user.password = body.newPassword;
      return ok();
    })),

    http.get(url("structures/current/api-keys"), protect(() => json(data.apiKeys))),
    http.patch(url("structures/current/api-keys"), protect(({ body }) => {
      data.apiKeys = body;
      return ok();
    })),
    http.patch(url("structures/current/theme"), protect(({ body }: { body: { color: string | null } }) => {
      if (body.color !== null && !/^#[0-9A-F]{6}$/i.test(body.color)) {
        return HttpResponse.json({ message: "Color must have the format #RRGGBB" }, { status: 400 });
      }
      data.user.themeColor = body.color?.toUpperCase();
      return ok();
    })),

    http.post(url("floors"), protect(({ body }: { body: { name: string } }) => {
      const floor: Floor = { id: nextId++, name: body.name, rooms: [] };
      data.floors.push(floor);
      return HttpResponse.json(floor, { status: 201 });
    })),
    http.put(url("floors/:id"), protect(({ params, body }: { params: Record<string, string>, body: Floor }) => {
      const floor = data.floors.find(({ id }) => id === Number(params.id));
      if (!floor) return notFound();
      floor.name = body.name;
      return json(floor);
    })),
    http.delete(url("floors/:id"), protect(({ params }) => {
      data.floors = data.floors.filter(({ id }) => id !== Number(params.id));
      return ok();
    })),

    http.post(url("rooms"), protect(({ body }: { body: Omit<Room, "id"> }) => {
      const floor = data.floors.find(({ id }) => id === body.floorId);
      if (!floor) return notFound();
      const room = { id: nextId++, ...body };
      floor.rooms.push(room);
      return HttpResponse.json(room, { status: 201 });
    })),
    http.put(url("rooms/:id"), protect(({ params, body }: { params: Record<string, string>, body: Room }) => {
      const room = rooms().find(({ id }) => id === Number(params.id));
      if (!room) return notFound();
      Object.assign(room, body);
      return json(room);
    })),
    http.delete(url("rooms/:id"), protect(({ params }) => {
      for (const floor of data.floors) {
        floor.rooms = floor.rooms.filter(({ id }) => id !== Number(params.id));
      }
      return ok();
    })),

    http.get(url("bookings"), protect(({ query }) => json(
      data.bookings.filter(booking => overlaps(booking, query)).map(booking => ({
        ...booking,
        tiles: booking.tiles.map(({ clients, ...tile }) => ({ ...tile, persons: clients.length })),
      }))
    ))),
    http.get(url("bookings/by-name"), protect(({ query }) => json(
      data.bookings
        .filter(booking => overlaps(booking, query) && matches(booking.name, query.get("name")))
        .map(({ id, status, name, lastModified, from, to, color, tiles }) => (
          { id, status, name, lastModified, from, to, color, occupations: tiles.length }
        ))
    ))),
    http.get(url("bookings/:id"), protect(({ params }) => {
      const booking = data.bookings.find(({ id }) => id === params.id);
      return booking
        ? json({ ...booking, tiles: booking.tiles.map(({ clients, ...tile }) => ({ ...tile, persons: clients })) })
        : notFound();
    })),

    http.post(url("assignments"), protect(({ body }: { body: { colors: Record<string, never>, rooms: Record<string, number | null> } }) => {
      for (const booking of data.bookings) {
        booking.color = body.colors[booking.id] ?? booking.color;
        for (const tile of booking.tiles) {
          if (tile.id in body.rooms) {
            tile.roomId = body.rooms[tile.id] ?? undefined;
          }
        }
      }
      return ok();
    })),

    http.get(url("clients/by-tile"), protect(({ query }) => json(
      data.bookings
        .filter(({ id }) => id === query.get("bookingId"))
        .flatMap(({ tiles }) => tiles)
        .filter(({ id }) => id === query.get("tileId"))
        .flatMap(({ clients }) => clients)
    ))),
    http.get(url("clients/by-query"), protect(({ query }) => json(
      data.bookings.flatMap(booking => booking.tiles.flatMap(({ clients }) => clients)
        .filter(client => matches(`${client.name} ${client.surname}`, query.get("query")))
        .map(client => ({ ...client, bookingName: booking.name, bookingFrom: booking.from, bookingTo: booking.to })))
    ))),

    http.post(url("police"), protect(ok)),
    http.get(url("police/ricevuta"), protect(() => new HttpResponse("%PDF-1.4 fake", { headers: { "Content-Type": "application/pdf" } }))),
    http.get(url("police/provinces"), protect(() => json(data.provinces))),

    http.get(url("city-tax"), protect(() => json(data.cityTax))),

    http.get(url("istat/movements"), protect(() => json(data.istat))),
    http.post(url("istat/movements"), protect(ok)),
    http.get(url("istat/countries"), protect(() => json(data.countries))),
  ];

  return api;
}

function tokensOf(generation: number): TokenResponse {
  return { accessToken: `access-${generation}`, refreshToken: `refresh-${generation}` };
}

function overlaps(booking: FakeBooking, query: URLSearchParams): boolean {
  return booking.from <= (query.get("to") ?? "") && booking.to >= (query.get("from") ?? "");
}

function matches(value: string, search: string | null): boolean {
  return value.toLowerCase().includes((search ?? "").toLowerCase());
}
