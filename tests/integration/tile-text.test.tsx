import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { startApp } from "./app";

/** Shows one booking in a calendar where each letter takes ten pixels and the text of a tile has the given width. */
async function showTile(name: string, roomType: string, width: number) {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
    { measureText: (text: string) => ({ width: text.length * 10 }) } as never
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  const getComputedStyle = window.getComputedStyle;
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => new Proxy(getComputedStyle(element, pseudo), {
    get: (style, key) => key === "getPropertyValue"
      ? (name: string) => name === "letter-spacing" ? "0px" : style.getPropertyValue(name)
      : Reflect.get(style, key, style),
  }));

  await startApp("/app/table", { prepare: ({ data }) => {
    data.bookings = [{ ...data.bookings[0], name, tiles: [{ ...data.bookings[0].tiles[0], roomType }] }];
  } });
  await screen.findByText("Piano Terra");
}

describe("name in a tile", () => {
  it.each([
    ["Maria Teresa Colonna", 320, "Maria Teresa Colonna - 2 persone"],
    ["Maria Teresa Colonna", 319, "Maria Teresa - 2 persone"],
    ["Maria Teresa Colonna", 249, "Maria Teresa - 2"],
    ["Maria Teresa Colonna", 169, "M.Teresa - 2"],
    ["Maria Teresa Colonna", 129, "M.T. - 2"],
    ["Maria Teresa Colonna", 79, "2"],
    // parts written in different ways: none is left out
    ["Pino de Rossi", 250, "Pino de Rossi - 2 persone"],
    ["Pino de Rossi", 249, "Pino de Rossi - 2"],
    ["Pino de Rossi", 179, "P.de Rossi - 2"],
    ["Pino de Rossi", 149, "P.R. - 2"],
    ["anna maria verdi", 279, "anna maria - 2 persone"],
    ["anna maria verdi", 119, "a.m. - 2"],
    ["Anna Verdi", 219, "Anna Verdi - 2"],
  ])("%s in %i pixels", async (name, width, expected) => {
    await showTile(name, "Suite", width);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});

describe("room type in a tile", () => {
  it.each([
    ["Camera Matrimoniale", 120, "Matrimoniale"],
    ["Camera Matrimoniale", 119, "Mt"],
    ["Camera Doppia uso singola", 100, "DUS"],
    ["Suite", 49, "St"],
  ])("%s in %i pixels", async (roomType, width, expected) => {
    await showTile("Anna Verdi", roomType, width);
    expect(await screen.findByText(expected, { selector: ".MuiGrid-item *" })).toBeInTheDocument();
  });
});
