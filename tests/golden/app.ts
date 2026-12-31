import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defineNetworkFixture, type NetworkFixture } from "@msw/playwright";

import { createFakeApi, http, HttpResponse, NOW, url, type FakeApi } from "../fake-api";

export { expect };

type Fixtures = {
  api: FakeApi,
  network: NetworkFixture,
  /** Opens a page as a logged in user and waits until its fonts are there. */
  open: (path: string, options?: { loggedIn?: boolean }) => Promise<void>,
  /** Never answers the requests to a path of the API. */
  hold: (path: string) => void,
};

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  api: async ({}, use) => use(createFakeApi()),

  network: [async ({ context, api }, use) => {
    // a path that the fake API does not know must not get index.html as its answer
    const unknown = http.all(url("*"), () => new HttpResponse(null, { status: 501 }));
    const network = defineNetworkFixture({ context, handlers: [...api.handlers, unknown] });
    await network.enable();
    await use(network);
    await network.disable();
  }, { auto: true }],

  open: async ({ page, api }, use) => {
    const problems: string[] = [];
    page.on("pageerror", error => problems.push(error.message));

    await use(async (path, { loggedIn = true } = {}) => {
      await page.clock.setFixedTime(new Date(NOW));
      if (loggedIn) {
        await page.addInitScript(({ accessToken, refreshToken }) => {
          window.localStorage.setItem("accessToken", accessToken);
          window.localStorage.setItem("refreshToken", refreshToken);
        }, api.tokens);
      }
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
    });

    expect(problems).toEqual([]);
  },

  hold: async ({ network }, use) => use(path => {
    network.use(http.all(url(path), () => new Promise<never>(() => undefined)));
  }),
});

/** The button with the given Material icon, recognized by its shape: a build has no names of icons. */
export function iconButton(scope: Page | Locator, icon: string): Locator {
  const page = "page" in scope ? scope.page() : scope;
  // read as text: importing it loads all of Material UI, which takes half a minute in Docker on Windows
  const [, shape] = / d: "([^"]+)"/.exec(readFileSync(`node_modules/@mui/icons-material/${icon}.js`, "utf8"))!;
  return scope.getByRole("button").filter({ has: page.locator(`svg:has(path[d="${shape}"])`) });
}

/** The text of a tile in the calendar. */
export function tile(page: Page, name: string): Locator {
  return page.getByText(`${name} - `).first();
}

/** Opens the calendar and waits for its tiles. */
export async function openCalendar(page: Page, open: Fixtures["open"]): Promise<void> {
  await open("/app/table");
  await expect(tile(page, "Mario Rossi")).toBeVisible();
  await settle(page);
}

/** Waits until nothing moves any more. Animations without an end, like the ones of a loading page, do not count. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const moving = () => document.getAnimations().some(animation => (
      animation.playState === "running" && animation.effect?.getComputedTiming().endTime !== Infinity
    ));
    // the end of an animation can start the next one a moment later
    for (let quiet = 0; quiet < 5;) {
      await new Promise(resolve => setTimeout(resolve, 20));
      quiet = moving() ? 0 : quiet + 1;
    }
  });
}

/** Moves the mouse where it touches nothing and waits until nothing moves. */
export async function leave(page: Page): Promise<void> {
  await page.mouse.move(0, 899);
  await settle(page);
}
