import { type Locator, type Page } from "@playwright/test";

import { expect, iconButton, leave, openCalendar, settle, test, tile } from "./app";

/** Takes pictures of a control: at rest, under the mouse, focused with the keyboard and pressed. */
async function takeStates(page: Page, control: Locator, name: string, { press = true, only = "" } = {}): Promise<void> {
  await leave(page);
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  if (!box) throw new Error(`${name} is not on the page`);
  // with some space around, for shadows
  const x = Math.max(box.x - 12, 0);
  const y = Math.max(box.y - 12, 0);
  const clip = { x, y, width: Math.min(box.width + 24, 1600 - x), height: Math.min(box.height + 24, 900 - y) };

  await expect(page).toHaveScreenshot(`${name}-rest.png`, { clip });
  if (only === "rest") return;
  // the browser shows the focus only after a key was pressed
  await page.keyboard.press("Shift");
  await control.focus();
  await expect(page).toHaveScreenshot(`${name}-focus.png`, { clip });
  await control.blur();
  await control.hover();
  await expect(page).toHaveScreenshot(`${name}-hover.png`, { clip });
  if (!press) return;
  await page.mouse.down();
  await expect(page).toHaveScreenshot(`${name}-pressed.png`, { clip });
  // released elsewhere: the control does nothing
  await leave(page);
  await page.mouse.up();
}

test("login", async ({ page, open }) => {
  await open("/login", { loggedIn: false });
  await takeStates(page, page.getByRole("button", { name: "Log-in" }), "filled-button");
  await takeStates(page, page.getByLabel("Username"), "text-field");
});

test("calendar", async ({ page, open }) => {
  await openCalendar(page, open);
  await takeStates(page, page.getByRole("combobox"), "select", { press: false }); // it opens as soon as it is pressed
  await takeStates(page, page.getByRole("button", { name: "Mar - Apr 2027" }), "text-button-period");
  await takeStates(page, iconButton(page, "ChevronRightOutlined"), "icon-button");
});

test("drawer", async ({ page, open }) => {
  await openCalendar(page, open);
  await iconButton(page, "Menu").click();
  await expect(page.getByText("Strumenti")).toBeVisible();
  await takeStates(page, page.getByRole("link", { name: "Calendario" }).getByRole("button"), "drawer-selected");
  await takeStates(page, page.getByRole("link", { name: "Strumenti" }).getByRole("button"), "drawer-entry");
});

test("menu", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Mario Rossi").click({ button: "right" });
  await takeStates(page, page.getByRole("menuitem", { name: "Rimuovi occupazione" }), "menu-entry");
});

test("colours", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Mario Rossi").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Assegna colore" }).hover();
  const colour = page.getByRole("menu").last().getByRole("button").nth(2);
  await expect(colour).toBeVisible();
  await settle(page);
  await colour.hover();
  const clip = await page.getByRole("menu").last().boundingBox() ?? undefined;
  await expect(page).toHaveScreenshot("colour-hover.png", { clip });
  await page.mouse.down();
  await expect(page).toHaveScreenshot("colour-pressed.png", { clip });
});

test("save buttons", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Mario Rossi").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rimuovi occupazione" }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await takeStates(page, iconButton(page, "Save"), "fab-save");
  await takeStates(page, iconButton(page, "Restore"), "text-button-restore");
});

test("bookings", async ({ page, open }) => {
  await open("/app/bookings");
  await expect(page.getByText("Mario Rossi")).toBeVisible();
  await takeStates(page, page.getByRole("link").filter({ hasText: "Mario Rossi" }).getByRole("button"), "booking");
});

test("tools", async ({ page, open }) => {
  await open("/app/tools");
  await takeStates(page, page.getByRole("button", { name: "Calcola" }), "text-button");
  await takeStates(page, page.getByRole("button", { name: "Polizia" }), "chip");
});

test("ISTAT", async ({ page, open }) => {
  await open("/app/tools/istat");
  await expect(page.getByText("Germania").first()).toBeVisible();
  await takeStates(page, iconButton(page, "AddOutlined").first(), "fab-small");
  await takeStates(page, iconButton(page, "EditOutlined").first(), "icon-button-contained");
});

test("disabled button", async ({ page, open, hold }) => {
  hold("users/current");
  await open("/app/settings");
  const button = page.getByRole("button", { name: "Salva" });
  await expect(button).toBeDisabled();
  await takeStates(page, button, "filled-button-disabled", { only: "rest" });
});

test("settings", async ({ page, open }) => {
  await open("/app/settings");
  await takeStates(page, page.getByRole("tab", { name: "Struttura" }), "tab");
  await page.getByRole("tab", { name: "Struttura" }).click();
  await takeStates(page, page.getByRole("button", { name: "Crea piano" }), "fab-extended");
  await page.getByRole("button", { name: "Crea camera" }).first().click();
  await takeStates(page, iconButton(page, "CheckOutlined"), "filled-icon-button");
});

for (const [name, day] of [["day-selected", "10"], ["day", "25"]]) {
  test(`date picker: ${name}`, async ({ page, open }) => {
    await openCalendar(page, open);
    await page.getByRole("button", { name: "Mar - Apr 2027" }).click();
    await takeStates(page, page.getByRole("gridcell", { name: day }), name);
  });
}
