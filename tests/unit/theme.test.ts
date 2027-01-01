import { type Palette } from "@mui/material/styles";
import { describe, expect, it } from "vitest";

import theme, { DEFAULT_COLOR, makeTheme } from "../../src/components/m3/theme";

const main = (palette: Palette, name: string) => (palette[name as keyof Palette] as { main: string }).main;

describe("theme", () => {
  it("gives the colours of the website of the rifugio from its primary colour", () => {
    const { palette } = makeTheme("#A43944");
    const colors = {
      primary: "#a43944", primaryContainer: "#ffdada", secondaryContainer: "#ffdada", inversePrimary: "#ffb3b5",
      surface: "#fff8f7", onSurface: "#201a1a", surfaceContainerLow: "#fef1f0", surfaceContainer: "#f8ebea", surfaceDim: "#e4d7d7",
      outline: "#857373",
    };
    expect(Object.fromEntries(Object.keys(colors).map(name => [name, main(palette, name)]))).toEqual(colors);
    expect(palette.background).toMatchObject({ default: "#fff8f7", paper: "#fff8f7" });
  });

  it("does not change the colours that have a meaning", () => {
    const { palette } = makeTheme("#A43944");
    const names = Object.keys(theme.palette).filter(name => /^(on)?(booking|info|warning|success)/i.test(name));
    // three that come from Material UI, and four of each: itself, its container and the texts on them
    expect(names).toHaveLength(1 + 4 * 10);
    for (const name of names) {
      expect([name, main(palette, name)]).toEqual([name, main(theme.palette, name)]);
    }
  });

  it("is made from the default colour when there is no other", () => {
    expect(main(theme.palette, "primary")).toBe(main(makeTheme(DEFAULT_COLOR).palette, "primary"));
    expect(main(theme.palette, "primary")).not.toBe(main(makeTheme("#A43944").palette, "primary"));
  });

  it("raises surfaces towards the primary colour", () => {
    const { palette } = makeTheme("#A43944");
    // a twentieth of the way from #fff8f7 to #a43944
    expect(main(palette, "surface1")).toBe("#faeeee");
  });
});
