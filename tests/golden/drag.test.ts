import { type Page } from "@playwright/test";

import { expect, iconButton, leave, openCalendar, test, tile } from "./app";

/** Takes a tile with the mouse and holds it. */
async function grab(page: Page, name: string): Promise<{ x: number, y: number }> {
  const box = await tile(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on the page`);
  const start = { x: box.x + 10, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 5, start.y + 5, { steps: 3 });
  return start;
}

async function rowOf(page: Page, room: string): Promise<number> {
  const box = await page.getByText(room, { exact: true }).boundingBox();
  if (!box) throw new Error(`Room ${room} is not on the page`);
  return box.y + box.height / 2;
}

test("moves a booking to a free room and saves it", async ({ page, open, api }) => {
  await openCalendar(page, open);
  const start = await grab(page, "Mario Rossi");
  const row = await rowOf(page, "103");
  await page.mouse.move(start.x + 5, row, { steps: 10 });
  await expect(page).toHaveScreenshot("held.png");

  await page.mouse.up();
  await expect(iconButton(page, "Save")).toBeVisible();
  await leave(page);
  const box = await tile(page, "Mario Rossi").boundingBox();
  expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) / 2 - row)).toBeLessThan(30);
  await expect(page).toHaveScreenshot("dropped.png");

  await iconButton(page, "Save").click();
  // the message goes away by itself after a second
  await expect(page.getByText("Modifiche salvate!")).toBeVisible();
  await expect(page.getByText("Modifiche salvate!")).toHaveCount(0);
  await leave(page);
  await expect(page).toHaveScreenshot("saved.png");
  expect(api.callsTo("POST", "assignments").map(({ body }) => body)).toEqual([{ colors: {}, rooms: { "1-1": 3 } }]);
});

test("puts a booking back when it is dropped on a taken room", async ({ page, open }) => {
  await openCalendar(page, open);
  const before = await tile(page, "Mario Rossi").boundingBox();
  const start = await grab(page, "Mario Rossi");
  await page.mouse.move(start.x + 5, await rowOf(page, "201"), { steps: 10 });
  await page.mouse.up();
  await leave(page);

  await expect(page).toHaveScreenshot("put-back.png");
  expect(await tile(page, "Mario Rossi").boundingBox()).toEqual(before);
  await expect(iconButton(page, "Save")).toHaveCount(0);
});

test("takes a booking out of its room, and undoes it", async ({ page, open, api }) => {
  await openCalendar(page, open);
  const start = await grab(page, "Mario Rossi");
  await page.mouse.move(start.x + 5, await rowOf(page, "Non Assegnati"), { steps: 10 });
  await page.mouse.up();
  await expect(iconButton(page, "Restore")).toBeVisible();
  await leave(page);
  await expect(page).toHaveScreenshot("not-assigned.png");

  await iconButton(page, "Restore").click();
  await expect(iconButton(page, "Restore")).toHaveCount(0);
  await leave(page);
  await expect(page).toHaveScreenshot("undone.png");
  expect(api.callsTo("POST", "assignments")).toEqual([]);
});

test("gives a room to a booking without one", async ({ page, open, api }) => {
  await openCalendar(page, open);
  await tile(page, "Sofia Greco").scrollIntoViewIfNeeded();
  const start = await grab(page, "Sofia Greco");
  await page.mouse.move(start.x + 5, await rowOf(page, "103"), { steps: 10 });
  await page.mouse.up();
  await iconButton(page, "Save").click();
  await expect.poll(() => api.callsTo("POST", "assignments").map(({ body }) => body)).toEqual([{ colors: {}, rooms: { "10-1": 3 } }]);
});

for (const way of ["dragged back", "undone"]) {
  test(`shows the only booking without a room again when its move is ${way}`, async ({ page, open, api }) => {
    // Pierre Dupont arrives late in the month, so the calendar has to be scrolled to reach the booking
    for (const { id, tiles } of api.data.bookings) {
      for (const each of tiles) {
        each.roomId = id === "8" ? undefined : each.roomId ?? 3;
      }
    }
    await openCalendar(page, open);
    await tile(page, "Pierre Dupont").scrollIntoViewIfNeeded();
    const before = await tile(page, "Pierre Dupont").boundingBox();

    let start = await grab(page, "Pierre Dupont");
    await page.mouse.move(start.x + 5, await rowOf(page, "103"), { steps: 10 });
    await page.mouse.up();
    await expect(iconButton(page, "Restore")).toBeVisible();
    // the calendar must not jump back to its first day
    await expect(tile(page, "Pierre Dupont")).toBeInViewport();

    if (way === "undone") {
      await iconButton(page, "Restore").click();
    } else {
      start = await grab(page, "Pierre Dupont");
      await page.mouse.move(start.x + 5, await rowOf(page, "Non Assegnati"), { steps: 10 });
      await page.mouse.up();
    }
    await expect(iconButton(page, "Restore")).toHaveCount(0);
    await expect(tile(page, "Pierre Dupont")).toBeInViewport();
    expect((await tile(page, "Pierre Dupont").boundingBox())?.x).toBeCloseTo(before?.x ?? 0, 0);
  });
}

for (const way of ["dragged back", "undone"]) {
  test(`puts a booking without a room back in its row when its move is ${way}`, async ({ page, open, api }) => {
    // these three arrive on the same day
    for (const booking of api.data.bookings.filter(({ id }) => ["5", "8", "10"].includes(id))) {
      booking.tiles = booking.tiles.slice(-1).map(each => ({ ...each, from: "2027-03-23", nights: 3, roomId: undefined }));
      booking.from = "2027-03-23";
      booking.to = "2027-03-26";
    }
    const names = ["Famiglia Esposito", "Pierre Dupont", "Sofia Greco"];
    const places = () => Promise.all(names.map(name => tile(page, name).boundingBox()));
    await openCalendar(page, open);
    await tile(page, "Sofia Greco").scrollIntoViewIfNeeded();
    const before = await places();

    let start = await grab(page, "Famiglia Esposito");
    await page.mouse.move(start.x + 5, await rowOf(page, "103"), { steps: 10 });
    await page.mouse.up();
    await expect(iconButton(page, "Restore")).toBeVisible();

    if (way === "undone") {
      await iconButton(page, "Restore").click();
    } else {
      start = await grab(page, "Famiglia Esposito");
      await page.mouse.move(start.x + 5, await rowOf(page, "Non Assegnati"), { steps: 10 });
      await page.mouse.up();
    }
    await expect(iconButton(page, "Restore")).toHaveCount(0);
    await tile(page, "Sofia Greco").scrollIntoViewIfNeeded();
    const after = await places();
    const rows = (boxes: typeof before) => boxes.map(box => Math.round((box?.y ?? 0) - (boxes[0]?.y ?? 0)));
    expect(rows(before)).toEqual([0, 87, 174]);
    expect(rows(after)).toEqual(rows(before));
  });
}
