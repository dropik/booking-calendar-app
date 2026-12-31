import type { CDPSession, Page } from "@playwright/test";

import { expect, iconButton, openCalendar, settle, test, tile } from "./app";

// a tablet held upright
test.use({ hasTouch: true, isMobile: true, viewport: { width: 800, height: 900 } });

type Point = { x: number, y: number };

/** A finger on the screen. Its events go through the browser as real ones do, so it also scrolls the page and opens menus. */
class Finger {
  private client?: CDPSession;
  private at: Point = { x: 0, y: 0 };

  constructor(private readonly page: Page) {}

  private async send(type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", touchPoints: Point[]): Promise<void> {
    this.client ??= await this.page.context().newCDPSession(this.page);
    await this.client.send("Input.dispatchTouchEvent", { type, touchPoints });
  }

  async press(point: Point): Promise<void> {
    this.at = point;
    await this.send("touchStart", [point]);
  }

  async hold(point: Point, time = 700): Promise<void> {
    await this.press(point);
    await this.page.waitForTimeout(time);
  }

  async move({ x, y }: Point, steps = 10): Promise<void> {
    const from = this.at;
    for (let step = 1; step <= steps; step++) {
      this.at = { x: from.x + (x - from.x) * step / steps, y: from.y + (y - from.y) * step / steps };
      await this.send("touchMove", [this.at]);
      await this.page.waitForTimeout(16);
    }
  }

  async lift(): Promise<void> {
    await this.send("touchEnd", []);
  }

  async cancel(): Promise<void> {
    await this.send("touchCancel", []);
  }
}

async function centerOf(page: Page, name: string): Promise<Point> {
  const box = await tile(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on the page`);
  return { x: box.x + 10, y: box.y + box.height / 2 };
}

async function rowOf(page: Page, room: string): Promise<number> {
  const box = await page.getByText(room, { exact: true }).boundingBox();
  if (!box) throw new Error(`Room ${room} is not on the page`);
  return box.y + box.height / 2;
}

test("a finger moves a booking to a free room", async ({ page, open, api }) => {
  await openCalendar(page, open);
  const finger = new Finger(page);
  const start = await centerOf(page, "Mario Rossi");
  await finger.hold(start);
  const row = await rowOf(page, "103");
  await finger.move({ x: start.x, y: row });
  await finger.lift();

  await expect(iconButton(page, "Save")).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await settle(page);
  expect(Math.abs((await centerOf(page, "Mario Rossi")).y - row)).toBeLessThan(30);
  await iconButton(page, "Save").tap();
  await expect.poll(() => api.callsTo("POST", "assignments").map(({ body }) => body)).toEqual([{ colors: {}, rooms: { "1-1": 3 } }]);
});

test("a swipe over a booking scrolls the calendar", async ({ page, open }) => {
  await openCalendar(page, open);
  const finger = new Finger(page);
  const start = await centerOf(page, "Mario Rossi");
  await finger.press(start);
  await finger.move({ x: start.x, y: start.y - 200 });
  await finger.lift();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(iconButton(page, "Save")).toHaveCount(0);
});

test("a tap opens the booking", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Mario Rossi").tap();
  await expect(page.getByRole("presentation").getByText("Mario Rossi").first()).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("a finger that holds a booking and lets it go opens its menu", async ({ page, open }) => {
  await openCalendar(page, open);
  const finger = new Finger(page);
  await finger.hold(await centerOf(page, "Mario Rossi"));
  await finger.lift();
  await expect(page.getByRole("menuitem", { name: "Rimuovi occupazione" })).toBeVisible();
});

test("a booking stays under the finger, and the calendar scrolls at the end of the screen", async ({ page, open }) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await openCalendar(page, open);
  const finger = new Finger(page);
  const start = await centerOf(page, "Mario Rossi");
  await finger.hold(start);
  await finger.move({ x: start.x + 30, y: 300 });
  const held = await centerOf(page, "Mario Rossi");
  expect(held.x).toBeCloseTo(start.x + 30, 0);
  expect(held.y).toBeCloseTo(300, 0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await finger.move({ x: start.x, y: 480 });
  await expect(page.getByText("Non Assegnati", { exact: true })).toBeInViewport();
  const scrolled = await centerOf(page, "Mario Rossi");
  expect(scrolled.y).toBeCloseTo(480, 0);
  await finger.move({ x: start.x, y: await rowOf(page, "Non Assegnati") });
  await finger.lift();
  await expect(iconButton(page, "Restore")).toBeVisible();
});

test("a booking goes back when the browser takes the finger away", async ({ page, open }) => {
  await openCalendar(page, open);
  const before = await tile(page, "Mario Rossi").boundingBox();
  const finger = new Finger(page);
  const start = await centerOf(page, "Mario Rossi");
  await finger.hold(start);
  await finger.move({ x: start.x, y: await rowOf(page, "103") });
  await finger.cancel();
  await settle(page);
  expect(await tile(page, "Mario Rossi").boundingBox()).toEqual(before);
  await expect(iconButton(page, "Save")).toHaveCount(0);
});

test("a finger moves a booking in a calendar that is scrolled to the side", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Sofia Greco").scrollIntoViewIfNeeded();
  await settle(page);
  const finger = new Finger(page);
  const start = await centerOf(page, "Sofia Greco");
  await finger.hold(start);
  const held = await centerOf(page, "Sofia Greco");
  expect(held.x).toBeCloseTo(start.x, 0);
  expect(held.y).toBeCloseTo(start.y, 0);
  await finger.move({ x: start.x, y: await rowOf(page, "103") });
  await finger.lift();
  await expect(iconButton(page, "Save")).toBeVisible();
});
