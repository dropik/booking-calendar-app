import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { vi } from "vitest";

import { createFakeApi, type FakeApi } from "../fake-api";

export const server = setupServer();

export type App = {
  user: UserEvent,
  api: FakeApi,
  /** addresses the app sent the whole page to; jsdom can not leave the page */
  redirects: string[],
  store: typeof import("../../src/redux/store")["store"],
  /** the address shown in the browser */
  path: () => string,
};

type Options = {
  /** false: nobody has logged in yet */
  loggedIn?: boolean,
  /** changes to the fake data, before the app starts */
  prepare?: (api: FakeApi) => void,
};

/** Starts the whole app at the given address, with a new store, on top of a new fake API. */
export async function startApp(path: string, { loggedIn = true, prepare }: Options = {}): Promise<App> {
  const api = createFakeApi();
  prepare?.(api);
  server.use(...api.handlers);

  if (loggedIn) {
    window.localStorage.setItem("accessToken", "access-1");
    window.localStorage.setItem("refreshToken", "refresh-1");
  }

  const redirects: string[] = [];
  vi.stubGlobal("location", new Proxy(document.location, {
    get: (target, key) => Reflect.get(target, key, target),
    set: (_, key, value) => {
      redirects.push(`${key.toString()}: ${value}`);
      return true;
    },
  }));

  window.history.pushState(null, "", path);

  // the store and the refresh lock are created when their modules load
  vi.resetModules();
  const [{ store }, { default: App }, { default: theme }, { Provider }, { ThemeProvider }, pickers, adapter, { default: locale }] = await Promise.all([
    import("../../src/redux/store"),
    import("../../src/App"),
    import("../../src/components/m3/theme"),
    import("react-redux"),
    import("@mui/material/styles"),
    import("@mui/x-date-pickers/LocalizationProvider"),
    import("@mui/x-date-pickers/AdapterDateFns"),
    import("date-fns/locale/it"),
  ]);

  render(
    <Provider store={store}>
      <pickers.LocalizationProvider dateAdapter={adapter.AdapterDateFns} locale={locale}>
        <ThemeProvider theme={theme}>
          <App />
        </ThemeProvider>
      </pickers.LocalizationProvider>
    </Provider>
  );

  return {
    user: userEvent.setup(),
    api,
    redirects,
    store,
    path: () => document.location.pathname,
  };
}

/** The button drawn with the given Material icon: these buttons have no accessible name. */
export function iconButton(icon: string, container: HTMLElement = document.body): HTMLElement {
  return within(container).getByTestId(`${icon}Icon`).closest("button") as HTMLElement;
}

export async function findIconButton(icon: string, container: HTMLElement = document.body): Promise<HTMLElement> {
  return (await within(container).findByTestId(`${icon}Icon`)).closest("button") as HTMLElement;
}

/** The tile of a booking in the calendar. */
export function findTile(name: string): Promise<HTMLElement> {
  return screen.findByText(new RegExp(`^${name}`));
}
