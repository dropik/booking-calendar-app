import type { Page } from "@playwright/test";

import { expect, iconButton, leave, openCalendar, test, tile } from "./app";

/** Publishes another version and comes back to the page. */
async function publish(page: Page): Promise<void> {
  await page.route("**/index.html", route => route.fulfill({
    contentType: "text/html",
    body: "<!DOCTYPE html><html><head><meta name=\"version\" content=\"newer\"></head></html>",
  }));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("È disponibile una nuova versione dell'app.")).toBeVisible();
}

test("new version", async ({ page, open }) => {
  await openCalendar(page, open);
  await publish(page);
  await leave(page);
  await expect(page).toHaveScreenshot("new-version.png");

  await page.getByRole("button", { name: "Aggiorna" }).hover();
  await expect(page.getByRole("alert")).toHaveScreenshot("new-version-hover.png");
});

test("new version on the login page", async ({ page, open }) => {
  await open("/login", { loggedIn: false });
  await publish(page);
  await leave(page);
  await expect(page).toHaveScreenshot("new-version-login.png");
});

test("new version while there are changes", async ({ page, open }) => {
  await openCalendar(page, open);
  await tile(page, "Mario Rossi").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rimuovi occupazione" }).click();
  await expect(iconButton(page, "Save")).toBeVisible();
  await publish(page);
  await leave(page);
  await expect(page).toHaveScreenshot("new-version-changes.png");

  await page.getByRole("button", { name: "Aggiorna" }).click();
  await expect(page.getByRole("dialog").getByText("Aggiornare?")).toBeVisible();
  await leave(page);
  await expect(page).toHaveScreenshot("new-version-confirm.png");
});

test("new version while a dialog is open that came later than the message", async ({ page, open }) => {
  await openCalendar(page, open);
  await publish(page);
  await iconButton(page, "AccountCircleOutlined").click();
  await iconButton(page, "Settings").click();
  await page.getByRole("tab", { name: "Struttura" }).click();
  await page.getByRole("button", { name: "Crea piano" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill("attico");

  // the dialog hides from screen readers what was there before
  await page.getByRole("button", { name: "Aggiorna", includeHidden: true }).click();
  // a click works only on what nothing covers
  await page.getByRole("dialog").filter({ hasText: "Aggiornare?" }).getByRole("button", { name: "No" }).click();
  await expect(page.getByText("Aggiornare?")).not.toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Nome")).toHaveValue("attico");
});

test("pages that the browser kept from the old app load again", async ({ page, open }) => {
  const kept = "<!DOCTYPE html><html><head><title>Old</title></head><body><script src=\"/dist/bundle.js\"></script></body></html>";
  // one right after the other, in the same tab
  for (const path of ["/login", "/"]) {
    await page.route(url => url.pathname === path, route => route.fulfill({ contentType: "text/html", body: kept }), { times: 1 });
    await open(path, { loggedIn: false });
    await expect(page.getByRole("button", { name: "Log-in" })).toBeVisible();
  }
});

test("the app replaces the script of the old one", async ({ page, open }) => {
  const script = page.waitForResponse("**/dist/bundle.js");
  await open("/login", { loggedIn: false });
  expect(await (await script).text()).toContain("location.reload()");
});

test("updating loads the page again", async ({ page, open }) => {
  await openCalendar(page, open);
  await publish(page);
  await page.unroute("**/index.html");
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Aggiorna" }).click()]);
  await expect(tile(page, "Mario Rossi")).toBeVisible();
  await expect(page.getByText("È disponibile una nuova versione dell'app.")).toHaveCount(0);
});
