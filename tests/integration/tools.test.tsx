import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { http, HttpResponse, url } from "../fake-api";
import { chooseDay, disabledDays, enterDate, findMessage, hold, server, startApp } from "./app";

describe("city tax", () => {
  it("is calculated for the chosen period", async () => {
    const { user, api } = await startApp("/app/tools");
    await enterDate(user, screen.getByRole("group", { name: "Dal" }), "2027-02-01");
    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-02-28");
    await user.click(screen.getByRole("button", { name: "Calcola" }));

    expect(await screen.findByText("42 presenze")).toBeInTheDocument();
    expect(screen.getByText("5 presenze")).toBeInTheDocument();
    expect(screen.getByText("3 presenze")).toBeInTheDocument();
    expect(["Regolari", "Bambini <14", "Permanenze >10 giorni"].map(name => screen.getByText(name).nextSibling?.textContent))
      .toEqual(["42 presenze", "5 presenze", "3 presenze"]);
    expect(api.callsTo("GET", "city-tax").map(({ path }) => path)).toEqual(["city-tax?from=2027-02-01&to=2027-02-28"]);
  });

  it("is calculated for the period that is there at the start", async () => {
    const { user, api } = await startApp("/app/tools");
    await user.click(screen.getByRole("button", { name: "Calcola" }));
    await waitFor(() => expect(api.callsTo("GET", "city-tax").map(({ path }) => path)).toEqual(["city-tax?from=2027-03-10&to=2027-03-11"]));
  });

  it("is calculated for days chosen in the calendar", async () => {
    const { user, api } = await startApp("/app/tools");
    await chooseDay(user, screen.getByRole("group", { name: "Al" }), 25);
    await chooseDay(user, screen.getByRole("group", { name: "Dal" }), 20);
    await user.click(screen.getByRole("button", { name: "Calcola" }));

    await waitFor(() => expect(api.callsTo("GET", "city-tax").map(({ path }) => path)).toEqual(["city-tax?from=2027-03-20&to=2027-03-25"]));
  });

  it.each([
    ["Al", "2027-03-01", "2027-03-31", "from=2027-03-10&to=2027-03-31"],
    ["Dal", "2027-04-01", "2027-03-02", "from=2027-03-02&to=2027-03-11"],
  ])("is calculated once a wrong date in \"%s\" is corrected", async (label, wrong, corrected, period) => {
    const { user, api } = await startApp("/app/tools");
    await enterDate(user, screen.getByRole("group", { name: label }), wrong);
    // under both dates
    await waitFor(() => expect(screen.getAllByText("Periodo non valido")).toHaveLength(2));
    await enterDate(user, screen.getByRole("group", { name: label }), corrected);
    await waitFor(() => expect(screen.queryByText("Periodo non valido")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Calcola" }));
    await waitFor(() => expect(api.callsTo("GET", "city-tax").map(({ path }) => path)).toEqual([`city-tax?${period}`]));
  });

  it("is not calculated for a period that ends before it starts", async () => {
    const { user, api } = await startApp("/app/tools");
    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-01");
    expect(await screen.findAllByText("Periodo non valido")).not.toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Calcola" }));
    expect(api.callsTo("GET", "city-tax")).toEqual([]);

    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-31");
    await waitFor(() => expect(screen.queryByText("Periodo non valido")).not.toBeInTheDocument());
    await enterDate(user, screen.getByRole("group", { name: "Dal" }), "2027-04-01");
    expect(await screen.findAllByText("Periodo non valido")).not.toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Calcola" }));
    expect(api.callsTo("GET", "city-tax")).toEqual([]);
  });

  it("does not offer days that would end the period before it starts", async () => {
    const { user } = await startApp("/app/tools");
    await enterDate(user, screen.getByRole("group", { name: "Dal" }), "2027-03-05");
    await enterDate(user, screen.getByRole("group", { name: "Al" }), "2027-03-20");
    expect(await disabledDays(user, screen.getByRole("group", { name: "Al" }), [3, 4, 5, 6])).toEqual([3, 4]);
    expect(await disabledDays(user, screen.getByRole("group", { name: "Dal" }), [19, 20, 21, 22])).toEqual([21, 22]);
  });
});

describe("police", () => {
  it("receives the guests of today", async () => {
    const { user, api } = await startApp("/app/tools");
    await user.click(screen.getByRole("button", { name: "Polizia" }));

    expect(await findMessage("I dati sono stati mandati correttamente!")).toBeInTheDocument();
    expect(api.callsTo("POST", "police").map(({ body }) => body)).toEqual([{ date: "2027-03-10" }]);
    expect(screen.queryByTestId("CloseOutlinedIcon")).not.toBeInTheDocument();
    // the message goes away by itself after 3 seconds
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument(), { timeout: 8000 });
  });

  it("can not receive them twice at the same time", async () => {
    const { user } = await startApp("/app/tools");
    const sent = hold("police");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Polizia" }));
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(sent).toEqual(["POST"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("tells when the guests could not be sent", async () => {
    const { user } = await startApp("/app/tools");
    server.use(http.post(url("police"), () => HttpResponse.json({ message: "Dati non accettati" }, { status: 400 })));
    await user.click(screen.getByRole("button", { name: "Polizia" }));
    expect(await findMessage("Dati non accettati")).toBeInTheDocument();
  });
});

describe("receipt of the police", () => {
  let download: Mock;

  beforeEach(() => {
    download = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      download(this.href, this.download);
    });
  });

  async function askReceipt(prepare?: Parameters<typeof startApp>[1]) {
    const app = await startApp("/app/tools", prepare);
    await screen.findByTestId("AccountCircleOutlinedIcon");
    return { ...app, ask: () => app.user.click(screen.getByRole("button", { name: "Scarica ricevuta" })) };
  }

  it("is downloaded for the chosen day", async () => {
    const { user, api, ask } = await askReceipt();
    await enterDate(user, screen.getAllByRole("group")[0], "2027-03-05");
    await ask();

    await waitFor(() => expect(download).toHaveBeenCalledWith("blob:fake", "polizia-ricevuta-2027-03-05.pdf"));
    expect(api.callsTo("GET", "police/ricevuta")).toEqual([
      expect.objectContaining({ path: "police/ricevuta?date=2027-03-05", authorization: "Bearer access-1" })
    ]);
    expect(await screen.findByRole("button", { name: "Scarica ricevuta" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    // and once more
    await enterDate(user, screen.getAllByRole("group")[0], "2027-03-06");
    expect(download).toHaveBeenCalledOnce();
    await ask();
    await waitFor(() => expect(download.mock.calls.slice(1)).toEqual([["blob:fake", "polizia-ricevuta-2027-03-06.pdf"]]));
  });

  it("is asked for as a PDF, and the new token as JSON", async () => {
    const { api, ask } = await askReceipt();
    api.expireAccessToken();
    const asked: (string | null)[] = [];
    // no answer: the fake API answers after them
    server.use(
      http.get(url("police/ricevuta"), ({ request }) => { asked.push(request.headers.get("Accept")); }),
      http.post(url("auth/refresh"), ({ request }) => { asked.push(request.headers.get("Content-Type")); }),
    );
    await ask();
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(asked).toEqual(["application/pdf", "application/json", "application/pdf"]);
  });

  it("shows that it is being prepared", async () => {
    const { ask } = await askReceipt();
    hold("police/ricevuta");
    await ask();
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it("is not downloaded when it is empty", async () => {
    const { ask } = await askReceipt();
    server.use(http.get(url("police/ricevuta"), () => new HttpResponse("", { status: 200 })));
    await ask();
    expect(await findMessage("Niente data da scaricare!")).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it("is downloaded with a new token when the old one expired", async () => {
    const { api, ask } = await askReceipt();
    api.expireAccessToken();
    await ask();

    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(api.callsTo("GET", "police/ricevuta").map(call => call.authorization)).toEqual(["Bearer access-1", "Bearer access-2"]);
    expect(api.callsTo("POST", "auth/refresh").map(call => call.body)).toEqual([{ accessToken: "access-1", refreshToken: "refresh-1" }]);
    expect(window.localStorage.getItem("accessToken")).toBe("access-2");
  });

  it("sends to the login when the token can not be refreshed", async () => {
    const { api, ask, redirects } = await askReceipt();
    api.expireSession();
    await ask();
    await waitFor(() => expect(redirects).toEqual(["href: /login"]));
    expect(download).not.toHaveBeenCalled();
  });

  it("sends to the login when the API disappears while refreshing", async () => {
    const { api, ask, redirects } = await askReceipt();
    api.expireAccessToken();
    server.use(http.post(url("auth/refresh"), () => HttpResponse.error()));
    await ask();
    await waitFor(() => expect(redirects).toEqual(["href: /login"]));
  });

  it.each([
    [408, "Errore di connessione!"],
    [500, "Errore durante caricamento della ricevuta"],
  ])("tells why it can not be downloaded: %i", async (status, message) => {
    const { ask } = await askReceipt();
    server.use(http.get(url("police/ricevuta"), () => new HttpResponse(null, { status })));
    await ask();
    expect(await findMessage(message)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Scarica ricevuta" })).toBeInTheDocument();
  });

  it("tells when it still can not be downloaded with a new token", async () => {
    const { api, ask } = await askReceipt();
    api.expireAccessToken();
    let answers = 0;
    server.use(http.get(url("police/ricevuta"), () => new HttpResponse(null, { status: answers++ === 0 ? 401 : 500 })));
    await ask();
    expect(await findMessage("Errore durante caricamento della ricevuta")).toBeInTheDocument();
    expect(answers).toBe(2);
  });
});
