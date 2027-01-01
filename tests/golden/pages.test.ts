import { http, HttpResponse, url } from "../fake-api";
import { expect, iconButton, leave, openCalendar, settle, test, tile } from "./app";

test.describe("login", () => {
  test("form", async ({ page, open }) => {
    await open("/login", { loggedIn: false });
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page).toHaveScreenshot("login.png");
  });

  test("wrong password", async ({ page, open }) => {
    await open("/login", { loggedIn: false });
    await page.getByLabel("Username").fill("reception");
    await page.getByLabel("Password").fill("wrong");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Username o password sbagliati")).toBeVisible();
    await expect(page).toHaveScreenshot("login-wrong.png");
  });
});

test.describe("calendar", () => {
  test("period", async ({ page, open }) => {
    await openCalendar(page, open);
    await expect(page).toHaveScreenshot("calendar.png");
  });

  test("in the colour of the structure", async ({ page, api, open }) => {
    api.data.user.themeColor = "#A43944";
    await openCalendar(page, open);
    await expect(page).toHaveScreenshot("calendar-colour.png");
  });

  test("scrolled to the end", async ({ page, open }) => {
    await openCalendar(page, open);
    await tile(page, "Elena Ricci").scrollIntoViewIfNeeded();
    await page.mouse.move(800, 450);
    await page.mouse.wheel(5000, 0);
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-end.png");
  });

  test("fifteen days", async ({ page, open }) => {
    await openCalendar(page, open);
    await page.getByRole("combobox").click();
    await expect(page.getByRole("option", { name: "15 Giorni" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-days-list.png");
    await page.getByRole("option", { name: "15 Giorni" }).click();
    await expect(page.getByRole("option")).toHaveCount(0);
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-15-days.png");
  });

  test("panoramic view", async ({ page, open }) => {
    await openCalendar(page, open);
    await iconButton(page, "VisibilityOutlined").click();
    await expect(page.getByText("piano terra")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("panoramic.png");

    await page.mouse.move(800, 450);
    await page.mouse.wheel(5000, 0);
    await leave(page);
    await expect(page).toHaveScreenshot("panoramic-end.png");
  });

  test("closed floor", async ({ page, open }) => {
    await openCalendar(page, open);
    await iconButton(page, "ExpandLessOutlined").nth(1).click();
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-closed-floor.png");
  });

  test("loading", async ({ page, open, hold }) => {
    hold("bookings");
    hold("users/current");
    await open("/app/table");
    await expect(page).toHaveScreenshot("calendar-loading.png");
  });

  test("bookings at the ends of the period", async ({ page, open, api }) => {
    const [started, leaving] = ["2", "9"].map(id => api.data.bookings.find(booking => booking.id === id)!);
    // before the first day, without a room
    started.tiles[0].roomId = undefined;
    // on the last day
    leaving.to = "2027-04-08";
    leaving.tiles[0].nights = 2;
    await openCalendar(page, open);
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-started-earlier.png");

    await page.mouse.move(800, 450);
    await page.mouse.wheel(5000, 0);
    await leave(page);
    await expect(page).toHaveScreenshot("calendar-leaving-last-day.png");
  });

  test("without bookings", async ({ page, open, api }) => {
    api.data.bookings = [];
    await open("/app/table");
    await expect(page.getByText("Primo Piano")).toBeVisible();
    await expect(page).toHaveScreenshot("calendar-empty.png");
  });

  test("date picker", async ({ page, open }) => {
    await openCalendar(page, open);
    await page.getByRole("button", { name: "Mar - Apr 2027" }).click();
    await expect(page.getByRole("gridcell", { name: "25" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("date-picker.png");
    await page.getByRole("gridcell", { name: "25" }).hover();
    await expect(page).toHaveScreenshot("date-picker-hover.png");
  });

  test("error", async ({ page, open, network }) => {
    await openCalendar(page, open);
    network.use(http.get(url("bookings"), () => HttpResponse.json({ message: "Iperbooking non risponde" }, { status: 500 })));
    await iconButton(page, "ChevronRightOutlined").click();
    await expect(page.getByText("Iperbooking non risponde")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("error.png");
  });

  test("dropped changes", async ({ page, open, api }) => {
    await openCalendar(page, open);
    for (const name of ["Mario Rossi", "Anna Verdi", "Hans Müller"]) {
      await tile(page, name).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Rimuovi occupazione" }).click();
      api.data.bookings.find(booking => booking.name === name)!.status = "cancelled";
    }
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("Modifiche non salvate annullate")).toBeVisible();
    await expect(iconButton(page, "Save")).toHaveCount(0);
    await leave(page);
    await expect(page).toHaveScreenshot("dropped-changes.png");
  });
});

test.describe("tile", () => {
  for (const [name, file] of [
    ["Mario Rossi", "details"],
    ["Luca D'Angelo", "details-too-many-people"],
    ["Anna Verdi", "details-other-type"],
    ["Hans Müller", "details-not-paid"],
    ["Sofia Greco", "details-not-assigned"],
  ]) {
    test(`details of ${name}`, async ({ page, open }) => {
      await openCalendar(page, open);
      await tile(page, name).click();
      await expect(page.getByRole("button", { name: "Mostra prenotazione" })).toBeVisible();
      await leave(page);
      await expect(page).toHaveScreenshot(`${file}.png`);
    });
  }

  test("details while loading", async ({ page, open, hold }) => {
    hold("clients/by-tile");
    await openCalendar(page, open);
    await tile(page, "Mario Rossi").click();
    await expect(page.getByText("Ospiti")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("details-loading.png");
  });

  test("menu and colours", async ({ page, open }) => {
    await openCalendar(page, open);
    await tile(page, "Sofia Greco").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Assegna colore" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("menu.png");
    await page.getByRole("menuitem", { name: "Assegna colore" }).hover();
    await expect(page.getByRole("menu").last().getByRole("button")).toHaveCount(8);
    await expect(page).toHaveScreenshot("menu-colours.png");
  });
});

test.describe("around the pages", () => {
  test("drawer", async ({ page, open }) => {
    await openCalendar(page, open);
    await iconButton(page, "Menu").click();
    await expect(page.getByText("Strumenti")).toBeVisible();
    await leave(page);
    // every release has another number, and the screenshot must not change with it
    await page.getByText(/^\d+\.\d+\.\d+$/).evaluate(version => { version.textContent = "1.6.3"; });
    await expect(page).toHaveScreenshot("drawer.png");
  });

  test("user menu", async ({ page, open }) => {
    await open("/app/tools");
    await iconButton(page, "AccountCircleOutlined").click();
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("user-menu.png");
  });
});

test.describe("bookings", () => {
  test("list", async ({ page, open }) => {
    await open("/app/bookings");
    await expect(page.getByText("Mario Rossi")).toBeVisible();
    await expect(page).toHaveScreenshot("bookings.png");
  });

  test("loading", async ({ page, open, hold }) => {
    hold("bookings/by-name");
    await open("/app/bookings");
    await expect(page.getByLabel("Nome")).toBeVisible();
    await expect(page).toHaveScreenshot("bookings-loading.png");
  });

  test("details", async ({ page, open }) => {
    await open("/app/bookings/2027-03-12/5");
    await expect(page.getByText("Assunta Esposito")).toBeVisible();
    await expect(page).toHaveScreenshot("booking.png");
  });

  test("wrong period", async ({ page, open }) => {
    await open("/app/bookings");
    await expect(page.getByText("Mario Rossi")).toBeVisible();
    await page.getByRole("group", { name: "Al", exact: true }).getByRole("spinbutton").first().click();
    await page.keyboard.type("09032027");
    await page.getByLabel("Nome").focus();
    await expect(page.getByText("Periodo non valido").first()).toBeVisible();
    await expect(page).toHaveScreenshot("bookings-wrong-period.png", { caret: "hide" });
  });
});

test.describe("guests", () => {
  test("search", async ({ page, open }) => {
    await open("/app/clients");
    await expect(page.getByPlaceholder("Cerca cliente")).toBeVisible();
    await expect(page).toHaveScreenshot("clients.png");
    await page.getByPlaceholder("Cerca cliente").fill("rossi");
    await expect(page.getByText("Carla Rossi")).toBeVisible();
    await expect(page).toHaveScreenshot("clients-found.png");
    await iconButton(page, "ExpandMoreOutlined").first().click();
    await expect(page.getByRole("button", { name: "Mostra prenotazione" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("clients-details.png");
  });
});

test.describe("tools", () => {
  test("page", async ({ page, open }) => {
    await open("/app/tools");
    await expect(page.getByText("Esporta dati")).toBeVisible();
    await expect(page).toHaveScreenshot("tools.png");
    await page.getByRole("button", { name: "Calcola" }).click();
    await expect(page.getByText("42 presenze")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("tools-city-tax.png");
  });

  test("open date field", async ({ page, open }) => {
    await open("/app/tools");
    await page.getByRole("button", { name: /Choose date|Scegli/ }).first().click();
    await expect(page.getByRole("gridcell", { name: "25" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("tools-date.png");
  });

  test("message", async ({ page, open }) => {
    await open("/app/tools");
    await page.getByRole("button", { name: "Polizia" }).click();
    await expect(page.getByText("I dati sono stati mandati correttamente!")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("tools-sent.png");
  });
});

test.describe("ISTAT", () => {
  test("page", async ({ page, open }) => {
    await open("/app/tools/istat");
    await expect(page.getByText("Germania").first()).toBeVisible();
    await expect(page).toHaveScreenshot("istat.png");
  });

  test("loading", async ({ page, open, hold }) => {
    hold("istat/movements");
    await open("/app/tools/istat");
    await expect(page).toHaveScreenshot("istat-loading.png");
  });

  test("new entry", async ({ page, open }) => {
    await open("/app/tools/istat");
    await expect(page.getByText("Germania").first()).toBeVisible();
    await iconButton(page, "AddOutlined").first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("istat-new.png");
    await dialog.getByRole("button", { name: "Salva" }).click();
    await leave(page);
    await expect(page).toHaveScreenshot("istat-new-errors.png");
    await dialog.getByRole("combobox").click();
    await expect(page.getByRole("option", { name: "BO", includeHidden: true })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("istat-new-list.png");
  });

  test("negative presences", async ({ page, open, api }) => {
    api.data.istat.movements[1].partenze = 16;
    await open("/app/tools/istat");
    await page.getByRole("button", { name: "Accetta" }).click();
    await expect(page.getByRole("dialog").getByText("Presenze negative")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("istat-negative.png");
  });

  test("leaving with changes", async ({ page, open }) => {
    await open("/app/tools/istat");
    await iconButton(page, "EditOutlined").first().click();
    await page.getByRole("dialog").getByRole("spinbutton").first().fill("5");
    await page.getByRole("dialog").getByRole("button", { name: "Salva" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await iconButton(page, "ArrowBackOutlined").click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Sì" })).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("istat-leave.png");
  });
});

test.describe("settings", () => {
  test("loading", async ({ page, open, hold }) => {
    hold("users/current");
    await open("/app/settings");
    await page.getByRole("tab", { name: "Struttura" }).click();
    await leave(page);
    await expect(page).toHaveScreenshot("settings-structure-loading.png");
  });

  test("user", async ({ page, open }) => {
    // opened from another page: the name is missing when this one is loaded directly
    await open("/app/tools");
    await iconButton(page, "AccountCircleOutlined").click();
    await iconButton(page, "Settings").click();
    await leave(page);
    await expect(page.getByLabel("Nome visualizzato")).toHaveValue("Reception");
    await expect(page).toHaveScreenshot("settings-user.png");
    await page.getByLabel("Nuova password", { exact: true }).fill("one");
    await page.getByLabel("Conferma nuova password").fill("two");
    await expect(page.getByText("Le password non coincidono")).toHaveCount(2);
    await expect(page).toHaveScreenshot("settings-user-errors.png");
  });

  test("structure", async ({ page, open }) => {
    await open("/app/settings");
    await page.getByRole("tab", { name: "Struttura" }).click();
    await expect(page.getByText("Camera 101")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("settings-structure.png");
    await page.getByRole("button", { name: "Crea piano" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("settings-new-floor.png");
  });

  test("colour being tried", async ({ page, open }) => {
    await open("/app/settings");
    await page.getByRole("tab", { name: "Struttura" }).click();
    await expect(page.getByText("Camera 101")).toBeVisible();
    await page.getByLabel("Colore", { exact: true }).fill("#A43944");
    await leave(page);
    await expect(page).toHaveScreenshot("settings-colour.png");
  });

  test("structure being edited", async ({ page, open }) => {
    await open("/app/settings");
    await page.getByRole("tab", { name: "Struttura" }).click();
    await expect(page.getByText("Camera 101")).toBeVisible();
    await settle(page);
    await page.getByRole("button", { name: "Crea camera" }).first().click();
    await iconButton(page, "CheckOutlined").click();
    // the first floor has no buttons any more: these belong to its rooms
    await iconButton(page, "EditOutlined").first().click();
    await leave(page);
    await expect(page).toHaveScreenshot("settings-structure-edit.png");
  });

  test("deleting a room", async ({ page, open }) => {
    await open("/app/settings");
    await page.getByRole("tab", { name: "Struttura" }).click();
    await expect(page.getByText("Camera 101")).toBeVisible();
    await settle(page);
    await iconButton(page, "DeleteOutlineOutlined").nth(1).click();
    await expect(page.getByRole("dialog").getByText("Rimuovere la camera?")).toBeVisible();
    await leave(page);
    await expect(page).toHaveScreenshot("settings-delete-room.png");
  });

  test("keys", async ({ page, open }) => {
    await open("/app/settings");
    await page.getByRole("tab", { name: "Chiavi API" }).click();
    await expect(page.locator("#iperbookingHotel")).toHaveValue("fake-hotel");
    await leave(page);
    await expect(page).toHaveScreenshot("settings-keys.png");
  });
});
