import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { ThemeProvider } from "@mui/material/styles";
import { itIT } from "@mui/x-date-pickers/locales";
import { it } from "date-fns/locale/it";

import { store } from "./redux/store";
import theme from "./components/m3/theme";

import App from "./App";

// Replaces the script of the old app that the browser may have kept, so that its other old pages load again too: see public/reload.js
fetch("/dist/bundle.js", { cache: "reload" }).catch(() => undefined);

const root = createRoot(document.getElementById("root")!);
root.render(
  <Provider store={store}>
    <LocalizationProvider
      dateAdapter={AdapterDateFns}
      adapterLocale={it}
      localeText={itIT.components.MuiLocalizationProvider.defaultProps.localeText}
    >
      <ThemeProvider theme={theme}>
        <App />
      </ThemeProvider>
    </LocalizationProvider>
  </Provider>
);
