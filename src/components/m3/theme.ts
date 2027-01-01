import React from "react";
import { createTheme, PaletteColor, PaletteColorOptions, PaletteOptions, Theme } from "@mui/material/styles";
import { argbFromHex, argbFromRgb, ColorGroup, CustomColorGroup, hexFromArgb, Scheme, themeFromSourceColor } from "@material/material-color-utilities";

import components from "./components";

/** The colour the palette is made from when the structure has none of its own. */
export const DEFAULT_COLOR = "#35692A";

const customColors = {
  info: "#02677D",
  warning: "#FF8344",
  booking1: "#CD3232",
  booking2: "#BF9740",
  booking3: "#B7BF40",
  booking4: "#68BF40",
  booking5: "#40BDBF",
  booking6: "#4086BF",
  booking7: "#4044BF",
  booking8: "#A640BF",
};

// Always made from the default colour: with the one of a structure the bookings could become too similar to each other,
// and a message about a success could look like an error.
const fixedTheme = themeFromSourceColor(
  argbFromHex(DEFAULT_COLOR),
  Object.entries(customColors).map(([name, color]) => ({ name, value: argbFromHex(color), blend: true }))
);

type SchemeColors = keyof ReturnType<Scheme["toJSON"]>;
type CustomColors = keyof ColorGroup;

function makePaletteFromARGB(argb: number): PaletteColorOptions {
  return {
    main: hexFromArgb(argb),
    light: hexFromArgb(argb),
    dark: hexFromArgb(argb),
  };
}

/** The names of a colour, of the text on it, of its container and of the text on the container. */
type CustomPaletteNames<Name extends string> =
  Name | `on${Capitalize<Name>}` | `${Name}Container` | `on${Capitalize<Name>}Container`;

function makeCustomPalettes<Name extends keyof typeof customColors>(name: Name): Record<CustomPaletteNames<Name>, PaletteColorOptions> {
  const { light, dark }: CustomColorGroup = fixedTheme.customColors[Object.keys(customColors).indexOf(name)];
  const makePalette = (color: CustomColors): PaletteColorOptions => ({
    main: hexFromArgb(light[color]),
    light: hexFromArgb(light[color]),
    dark: hexFromArgb(dark[color])
  });
  const capitalized = `${name[0].toUpperCase()}${name.slice(1)}`;

  return {
    [name]: makePalette("color"),
    [`on${capitalized}`]: makePalette("onColor"),
    [`${name}Container`]: makePalette("colorContainer"),
    [`on${capitalized}Container`]: makePalette("onColorContainer"),
  } as Record<CustomPaletteNames<Name>, PaletteColorOptions>;
}

type M3Colors =
  "onPrimary" | "primaryContainer" | "onPrimaryContainer" |
  "secondaryContainer" | "onSecondaryContainer" |
  "onError" |
  CustomPaletteNames<keyof typeof customColors> |
  "surface" | "onSurface" | "surfaceVariant" | "onSurfaceVariant" |
  "surfaceContainerLowest" | "surfaceContainerLow" | "surfaceContainer" | "surfaceContainerHighest" | "surfaceDim" |
  "surface1" | "surface2" | "surface3" | "surface5" |
  "outline" | "shadow" | "inverseSurface" | "inverseOnSurface" | "inversePrimary";

type M3Typography =
  "displayLarge" | "displayMedium" | "displaySmall" |
  "headlineLarge" | "headlineMedium" | "headlineSmall" |
  "titleLarge" | "titleMedium" | "titleSmall" |
  "labelLarge" | "labelMedium" | "labelSmall" |
  "bodyLarge" | "bodyMedium" | "bodySmall";

declare module "@mui/material/styles" {
  /* eslint-disable @typescript-eslint/no-empty-object-type */
  interface Palette extends Record<Exclude<M3Colors, "info" | "warning">, PaletteColor> {}
  interface PaletteOptions extends Partial<Record<Exclude<M3Colors, "info" | "warning">, PaletteColorOptions>> {}
  interface TypographyVariants extends Record<M3Typography, React.CSSProperties> {}
  interface TypographyVariantsOptions extends Partial<Record<M3Typography, React.CSSProperties>> {}
  /* eslint-enable @typescript-eslint/no-empty-object-type */

  type ThemePalettes = {
    [key in keyof Palette]: Palette[key] extends PaletteColor ? key : never
  }[keyof Palette];

  interface Easing {
    emphasized: string;
    emphasizedAccelerate: string;
    emphasizedDecelerate: string;
  }

  interface Duration {
    medium3: number;
    medium4: number;
    long1: number;
    long2: number;
    long3: number;
    long4: number;
  }

  interface Theme {
    opacities: {
      hover: number,
      focus: number,
      press: number,
      drag: number,
      disabled: number,
      disabledContainer: number,
      surface1: number,
      surface3: number
    };

    drawerWidth: string;
  }

  interface ThemeOptions {
    opacities?: {
      hover?: number,
      focus?: number,
      press?: number,
      drag?: number,
      disabled?: number,
      disabledContainer?: number,
      surface1?: number,
      surface3?: number
    };

    drawerWidth?: string;
  }
}

declare module "@mui/material/Typography" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface TypographyPropsVariantOverrides extends Record<M3Typography, true> {}
}

function makePalettes(color: string): PaletteOptions {
  const { palettes, schemes: { light, dark } } = themeFromSourceColor(argbFromHex(color));
  const surface = palettes.neutral.tone(98);

  const makePalette = (color: SchemeColors): PaletteColorOptions => ({
    main: hexFromArgb(light[color]),
    light: hexFromArgb(light[color]),
    dark: hexFromArgb(dark[color])
  });

  /** The higher a surface is, the more of the primary colour it contains. */
  const makeRaisedSurface = (primaryPart: number): PaletteColorOptions => {
    const mixChannel = (shift: number): number => {
      const channel = (color: number): number => (color >> shift) & 0xff;
      return Math.round(channel(surface) * (1 - primaryPart) + channel(light.primary) * primaryPart);
    };

    return makePaletteFromARGB(argbFromRgb(mixChannel(16), mixChannel(8), mixChannel(0)));
  };

  return {
    primary:              makePalette("primary"),
    onPrimary:            makePalette("onPrimary"),
    primaryContainer:     makePalette("primaryContainer"),
    onPrimaryContainer:   makePalette("onPrimaryContainer"),

    secondary:            makePalette("secondary"),
    secondaryContainer:   makePalette("secondaryContainer"),
    onSecondaryContainer: makePalette("onSecondaryContainer"),

    success:              makePaletteFromARGB(fixedTheme.schemes.light.primary),

    error:                makePalette("error"),
    onError:              makePalette("onError"),

    ...makeCustomPalettes("info"),
    ...makeCustomPalettes("warning"),
    ...makeCustomPalettes("booking1"),
    ...makeCustomPalettes("booking2"),
    ...makeCustomPalettes("booking3"),
    ...makeCustomPalettes("booking4"),
    ...makeCustomPalettes("booking5"),
    ...makeCustomPalettes("booking6"),
    ...makeCustomPalettes("booking7"),
    ...makeCustomPalettes("booking8"),

    surface: makePaletteFromARGB(surface),
    onSurface: makePalette("onSurface"),
    surfaceVariant: makePalette("surfaceVariant"),
    onSurfaceVariant: makePalette("onSurfaceVariant"),
    surfaceContainerLowest: makePaletteFromARGB(palettes.neutral.tone(100)),
    surfaceContainerLow: makePaletteFromARGB(palettes.neutral.tone(96)),
    surfaceContainer: makePaletteFromARGB(palettes.neutral.tone(94)),
    surfaceContainerHighest: makePaletteFromARGB(palettes.neutral.tone(90)),
    surfaceDim: makePaletteFromARGB(palettes.neutral.tone(87)),

    surface1: makeRaisedSurface(0.05),
    surface2: makeRaisedSurface(0.08),
    surface3: makeRaisedSurface(0.11),
    surface5: makeRaisedSurface(0.14),

    outline: makePalette("outline"),
    shadow: makePalette("shadow"),
    inverseSurface: makePalette("inverseSurface"),
    inverseOnSurface: makePalette("inverseOnSurface"),
    inversePrimary: makePalette("inversePrimary"),
    background: {
      default: hexFromArgb(surface),
      paper: hexFromArgb(surface),
    },
  };
}

/** Makes the theme of a structure from its colour, written as #RRGGBB. */
export function makeTheme(color: string): Theme {
  return createTheme({
    components,
    palette: makePalettes(color),

    typography: {
      displayLarge: {
        lineHeight: "4rem",
        fontSize: "3.5625rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      displayMedium: {
        lineHeight: "3.25rem",
        fontSize: "2.8125rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      displaySmall: {
        lineHeight: "2.75rem",
        fontSize: "2.25rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      headlineLarge: {
        lineHeight: "2.5rem",
        fontSize: "2rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      headlineMedium: {
        lineHeight: "2.25rem",
        fontSize: "1.75rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      headlineSmall: {
        lineHeight: "2rem",
        fontSize: "1.5rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      titleLarge: {
        lineHeight: "1.75rem",
        fontSize: "1.375rem",
        fontWeight: "400",
        letterSpacing: "0"
      },
      titleMedium: {
        lineHeight: "1.5rem",
        fontSize: "1rem",
        fontWeight: "500",
        letterSpacing: "0.0094rem"
      },
      titleSmall: {
        lineHeight: "1.25rem",
        fontSize: "0.875rem",
        fontWeight: "500",
        letterSpacing: "0.0071rem"
      },
      labelLarge: {
        lineHeight: "1.25rem",
        fontSize: "0.875rem",
        fontWeight: "500",
        letterSpacing: "0.0071rem"
      },
      labelMedium: {
        lineHeight: "1rem",
        fontSize: "0.75rem",
        fontWeight: "500",
        letterSpacing: "0.0417rem"
      },
      labelSmall: {
        lineHeight: "0.375rem",
        fontSize: "0.6875rem",
        fontWeight: "500",
        letterSpacing: "0.0455rem"
      },
      bodyLarge: {
        lineHeight: "1.5rem",
        fontSize: "1rem",
        fontWeight: "400",
        letterSpacing: "0.0094rem"
      },
      bodyMedium: {
        lineHeight: "1.25rem",
        fontSize: "0.875rem",
        fontWeight: "400",
        letterSpacing: "0.0179rem"
      },
      bodySmall: {
        lineHeight: "1rem",
        fontSize: "0.75rem",
        fontWeight: "400",
        letterSpacing: "0.0333rem"
      }
    },

    opacities: {
      hover: 0.08,
      focus: 0.12,
      press: 0.12,
      drag: 0.16,
      disabled: 0.38,
      disabledContainer: 0.12,
      surface1: 0.05,
      surface3: 0.11
    },

    drawerWidth: "22.5rem",

    transitions: {
      easing: {
        emphasized: "cubic-bezier(0.61, -0.02, 0.11, 0.94)",
        emphasizedAccelerate: "cubic-bezier(0.3, 0, 0.8, 0.15)",
        emphasizedDecelerate: "cubic-bezier(0.05, 0.7, 0.1, 1)",
      },
      duration: {
        medium3: 350,
        medium4: 400,
        long1: 450,
        long2: 500,
        long3: 550,
        long4: 600,
      }
    }
  });
}

export default makeTheme(DEFAULT_COLOR);
