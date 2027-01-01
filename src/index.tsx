import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { itIT } from "@mui/x-date-pickers/locales";
import { it } from "date-fns/locale/it";

import { store } from "./redux/store";

import App from "./App";
import TenantTheme from "./components/TenantTheme";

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
      <TenantTheme>
        <App />
      </TenantTheme>
    </LocalizationProvider>
  </Provider>
);
