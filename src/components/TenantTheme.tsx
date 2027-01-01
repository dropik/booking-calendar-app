import React, { useDeferredValue, useMemo } from "react";
import { ThemeProvider } from "@mui/material/styles";

import { useAppSelector } from "../redux/hooks";

import defaultTheme, { makeTheme } from "./m3/theme";

type TenantThemeProps = {
  children: React.ReactNode,
};

/** Colours the app like the structure of the user, or like the colour being tried in the settings. */
export default function TenantTheme({ children }: TenantThemeProps): React.JSX.Element {
  // a colour that is being chosen changes faster than the whole app can be drawn
  const color = useDeferredValue(useAppSelector(state => state.user.previewColor ?? state.user.themeColor));
  const theme = useMemo(() => color ? makeTheme(color) : defaultTheme, [color]);

  return (
    <ThemeProvider theme={theme}>
      {/* React moves it to the head. Phones draw their own bar at the top in this colour. */}
      <meta name="theme-color" content={theme.palette.surface.main} />
      {children}
    </ThemeProvider>
  );
}
