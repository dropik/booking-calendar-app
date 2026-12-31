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

test("updating loads the page again", async ({ page, open }) => {
  await openCalendar(page, open);
  await publish(page);
  await page.unroute("**/index.html");
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Aggiorna" }).click()]);
  await expect(tile(page, "Mario Rossi")).toBeVisible();
  await expect(page.getByText("È disponibile una nuova versione dell'app.")).toHaveCount(0);
});
