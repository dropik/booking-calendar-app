import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { expect, vi } from "vitest";

import { createFakeApi, http, HttpResponse, url, type FakeApi } from "../fake-api";
import { trackRedirects } from "../redirects";

export const server = setupServer();

/** The version of the app in the tests, given by vitest.config.mts. */
export const RUNNING_VERSION = "running";

/** New visitors get this version from now on. Returns the times it is asked for. */
export function serveVersion(version: string): number[] {
  const asked: number[] = [];
  server.use(http.get("*/index.html", () => {
    asked.push(Date.now());
    return new HttpResponse(`<!DOCTYPE html><html><head><meta name="version" content="${version}"></head></html>`);
  }));
  return asked;
}

export type App = {
  user: UserEvent,
  api: FakeApi,
  /** addresses the app sent the whole page to, and "reload" when it loaded the page again */
  redirects: string[],
  store: typeof import("../../src/redux/store")["store"],
  /** the address shown in the browser */
  path: () => string,
  close: () => void,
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
  serveVersion(RUNNING_VERSION);

  if (loggedIn) {
    window.localStorage.setItem("accessToken", "access-1");
    window.localStorage.setItem("refreshToken", "refresh-1");
  }

  const redirects = trackRedirects();
  window.history.pushState(null, "", path);

  // the store and the refresh lock are created when their modules load
  vi.resetModules();
  const [{ store }, { default: App }, { default: theme }, { Provider }, { ThemeProvider }, pickers, adapter, { itIT }, { it }] = await Promise.all([
    import("../../src/redux/store"),
    import("../../src/App"),
    import("../../src/components/m3/theme"),
    import("react-redux"),
    import("@mui/material/styles"),
    import("@mui/x-date-pickers/LocalizationProvider"),
    import("@mui/x-date-pickers/AdapterDateFns"),
    import("@mui/x-date-pickers/locales"),
    import("date-fns/locale/it"),
  ]);

  const { unmount } = render(
    <Provider store={store}>
      <pickers.LocalizationProvider
        dateAdapter={adapter.AdapterDateFns}
        adapterLocale={it}
        localeText={itIT.components.MuiLocalizationProvider.defaultProps.localeText}
      >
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
    close: unmount,
  };
}

/** Requests to this path are refused from now on, with the message "Non riuscito". Returns their methods. */
export function refuse(path: string): string[] {
  const refused: string[] = [];
  server.use(http.all(url(path), ({ request }) => {
    refused.push(request.method);
    return HttpResponse.json({ message: "Non riuscito" }, { status: 400 });
  }));
  return refused;
}

/** Requests to this path get no answer from now on. Returns their methods. */
export function hold(path: string): string[] {
  const held: string[] = [];
  server.use(http.all(url(path), ({ request }) => {
    held.push(request.method);
    return new Promise<never>(() => undefined);
  }));
  return held;
}

/** The button drawn with the given Material icon: these buttons have no accessible name. */
export function iconButton(icon: string, container: HTMLElement = document.body): HTMLElement {
  return within(container).getByTestId(`${icon}Icon`).closest("button") as HTMLElement;
}

export async function findIconButton(icon: string, container: HTMLElement = document.body): Promise<HTMLElement> {
  return (await within(container).findByTestId(`${icon}Icon`)).closest("button") as HTMLElement;
}

/** The text of a tile in the calendar. The details of a tile are always in the page, without the number of people. */
export function findTile(name: string): Promise<HTMLElement> {
  return screen.findByText(new RegExp(`^${name} - `));
}

export function queryTile(name: string): HTMLElement | null {
  return screen.queryByText(new RegExp(`^${name} - `));
}

/** jsdom does not run CSS transitions, so what waits for the end of one has to be told. */
export function endTransition(element: HTMLElement): void {
  fireEvent.transitionEnd(element);
}

/** Puts a date, given as year-month-day, in a date field. */
export async function writeDate(user: UserEvent, field: HTMLElement, date: string): Promise<void> {
  await user.click(within(field).getAllByRole("spinbutton")[0]);
  await user.paste(date.split("-").reverse().join("/"));
}

/** Puts a date, given as year-month-day, in a date field and leaves the field. */
export async function enterDate(user: UserEvent, field: HTMLElement, date: string): Promise<void> {
  await writeDate(user, field, date);
  // past the month, the year and the button of the calendar
  while (field.contains(document.activeElement)) {
    await user.tab();
  }
}

/** Opens the calendar of a date field and tells which of the given days can not be chosen. Closes it again. */
export async function disabledDays(user: UserEvent, field: HTMLElement, days: number[]): Promise<number[]> {
  await user.click(within(field.closest(".MuiFormControl-root") as HTMLElement).getByRole("button"));
  await screen.findAllByRole("gridcell");
  const disabled = days.filter(day => (screen.getByRole("gridcell", { name: `${day}` }) as HTMLButtonElement).disabled);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("gridcell")).not.toBeInTheDocument());
  return disabled;
}

/** Chooses a day of the month shown in the calendar of a date field. */
export async function chooseDay(user: UserEvent, field: HTMLElement, day: number): Promise<void> {
  await user.click(within(field.closest(".MuiFormControl-root") as HTMLElement).getByRole("button"));
  await user.click(await screen.findByRole("gridcell", { name: `${day}` }));
}

/** The way the app writes a date given as year-month-day; it depends on the version of the browser or of Node. */
export function italianDate(date: string): string {
  return new Date(date).toLocaleDateString("it");
}

/** Resolves with the message at the bottom of the page. An open dialog hides it from assistive technology. */
export async function findMessage(text: string | RegExp): Promise<HTMLElement> {
  // one message can follow another, for example "saved" after "saving"
  return waitFor(() => {
    const found = screen.getAllByRole("alert", { hidden: true }).flatMap(message => within(message).queryAllByText(text));
    expect(found).toHaveLength(1);
    return found[0];
  });
}
