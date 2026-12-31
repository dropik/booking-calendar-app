import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { startApp } from "./app";

/** Shows one booking in a calendar where each letter takes ten pixels and the text of a tile has the given width. */
async function showTile(name: string, roomTypes: string[], width: number, people = 2) {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
    { measureText: (text: string) => ({ width: text.length * 10 }) } as never
  );
  setWidth(width);
  const getComputedStyle = window.getComputedStyle;
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => new Proxy(getComputedStyle(element, pseudo), {
    get: (style, key) => key === "getPropertyValue"
      ? (name: string) => name === "letter-spacing" ? "0px" : style.getPropertyValue(name)
      : Reflect.get(style, key, style),
  }));

  await startApp("/app/table", { prepare: ({ data }) => {
    const [booking] = data.bookings;
    const [tile] = booking.tiles;
    data.bookings = [{ ...booking, name, tiles: roomTypes.map((roomType, index) => (
      { ...tile, id: `1-${index + 1}`, roomType, roomId: undefined, clients: tile.clients.slice(0, people) }
    )) }];
  } });
  await screen.findByText("Piano Terra");
}

function setWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
}

// only tiles have a badge: the same text can be somewhere else, such as a number among the days
const findInTile = (text: string) => screen.findByText(text, { selector: ".MuiBadge-root *" });

describe("name in a tile", () => {
  it.each([
    ["Maria Teresa Colonna", 320, "Maria Teresa Colonna - 2 persone"],
    ["Maria Teresa Colonna", 319, "Maria Teresa - 2 persone"],
    ["Maria Teresa Colonna", 240, "Maria Teresa - 2 persone"],
    ["Maria Teresa Colonna", 239, "Maria Teresa - 2"],
    ["Maria Teresa Colonna", 160, "Maria Teresa - 2"],
    ["Maria Teresa Colonna", 159, "M.Teresa - 2"],
    ["Maria Teresa Colonna", 120, "M.Teresa - 2"],
    ["Maria Teresa Colonna", 119, "M.T. - 2"],
    ["Maria Teresa Colonna", 80, "M.T. - 2"],
    ["Maria Teresa Colonna", 79, "2"],
    // parts written in different ways: none is left out
    ["Pino de Rossi", 250, "Pino de Rossi - 2 persone"],
    ["Pino de Rossi", 249, "Pino de Rossi - 2"],
    ["Pino de Rossi", 169, "P.de Rossi - 2"],
    ["Pino de Rossi", 139, "P.R. - 2"],
    ["anna maria verdi", 279, "anna maria - 2 persone"],
    ["anna maria verdi", 109, "a.m. - 2"],
    ["Anna Verdi", 219, "Anna Verdi - 2"],
    // the first and the last capital letter, and what is not a letter
    ["Anna Zoe Abate", 259, "Anna Zoe - 2 persone"],
    ["Anna de Zoe", 119, "A.Z. - 2"],
    ["Zoe de Abate", 139, "Z.A. - 2"],
    ["Maria Teresa 2", 260, "Maria Teresa 2 - 2 persone"],
    ["Maria Teresa 2", 259, "Maria Teresa 2 - 2"],
    ["Anna 4 Rossi", 129, "A.R. - 2"],
    ["3b hotel srl", 109, "3.h. - 2"],
    // a single word
    ["Verdi", 170, "Verdi - 2 persone"],
    ["Verdi", 89, "V. - 2"],
    ["verdi", 89, "v. - 2"],
    ["verdi", 59, "2"],
    // spaces around and between the words
    [" Anna  Verdi ", 220, "Anna Verdi - 2 persone"],
    [" Anna  Verdi ", 219, "Anna Verdi - 2"],
    [" Anna  Verdi ", 129, "A.Verdi - 2"],
    [" anna  maria  verdi ", 109, "a.m. - 2"],
    ["", 39, "2"],
  ])("%s in %i pixels", async (name, width, expected) => {
    await showTile(name, ["Suite"], width);
    expect(await findInTile(expected)).toBeInTheDocument();
  });

  it.each([
    [320, "Maria Teresa Colonna - 1 persona"],
    [319, "Maria Teresa - 1 persona"],
  ])("speaks of one person in %i pixels", async (width, expected) => {
    await showTile("Maria Teresa Colonna", ["Suite"], width, 1);
    expect(await findInTile(expected)).toBeInTheDocument();
  });

  it("is whole again when there is more space", async () => {
    await showTile("Maria Teresa Colonna", ["Camera Matrimoniale"], 80);
    expect(await findInTile("M.T. - 2")).toBeInTheDocument();
    expect(await findInTile("Mt")).toBeInTheDocument();
    setWidth(320);
    fireEvent(window, new Event("resize"));
    expect(await findInTile("Maria Teresa Colonna - 2 persone")).toBeInTheDocument();
    expect(await findInTile("Matrimoniale")).toBeInTheDocument();
  });
});

describe("room type in a tile", () => {
  it.each([
    ["Camera Matrimoniale", 120, "Matrimoniale"],
    ["Camera Matrimoniale", 119, "Mt"],
    ["Camera Doppia uso singola", 100, "DUS"],
    ["camera doppia", 60, "doppia"],
    ["Suite", 49, "St"],
    ["Camera Doppia  uso singola ", 100, "DUS"],
  ])("%s in %i pixels", async (roomType, width, expected) => {
    await showTile("Anna Verdi", [roomType], width);
    expect(await findInTile(expected)).toBeInTheDocument();
  });

  it("is shortened to its first letter and the next consonant", async () => {
    const consonants = [..."bcdfghklmnpqrstvwxz"];
    await showTile("Anna Verdi", consonants.map(consonant => `Aei${consonant}ou`), 30);
    for (const consonant of consonants) {
      expect(await findInTile(`A${consonant}`)).toBeInTheDocument();
    }
  });
});
