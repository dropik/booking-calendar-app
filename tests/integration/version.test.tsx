import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { http, HttpResponse, NOW } from "../fake-api";
import { endTransition, findIconButton, findMessage, findTile, iconButton, RUNNING_VERSION, server, serveVersion, startApp } from "./app";

const MESSAGE = "È disponibile una nuova versione dell'app.";
const MINUTE = 60_000;

/** What happens when somebody comes back to the page. Resolves when the version was asked and the answer was used. */
async function comeBack(): Promise<void> {
  const fetched = vi.spyOn(window, "fetch");
  fireEvent(window, new Event("focus"));
  const request = fetched.mock.calls.findIndex(([address]) => `${address as string}`.endsWith("/index.html"));
  expect(request).toBeGreaterThanOrEqual(0);
  await act(async () => {
    await (fetched.mock.results[request].value as Promise<Response>).catch(() => undefined);
    // the text of the page is read after that
    await new Promise(resolve => setTimeout(resolve, 50));
  });
  fetched.mockRestore();
}

const message = () => screen.queryByText(MESSAGE);
const button = (name: string) => screen.getByRole("button", { name });

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
}

describe("a new version", () => {
  it("is announced on every page, until somebody answers", async () => {
    await startApp("/login", { loggedIn: false });
    await comeBack();
    expect(message()).not.toBeInTheDocument();

    serveVersion("newer");
    await comeBack();
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
    fireEvent.click(document.body);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await comeBack();
    expect(message()).toBeInTheDocument();
  });

  it.each([
    ["the connection is back", () => fireEvent(window, new Event("online"))],
    ["the page is visible again", () => fireEvent(document, new Event("visibilitychange"))],
  ])("is looked for when %s", async (_, happen) => {
    await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    happen();
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
  });

  it("is looked for every minute, but not while the page is hidden", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(NOW) });
    await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(asked).toHaveLength(0);

    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(await findMessage(MESSAGE)).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it("is not looked for any more after the app was closed", async () => {
    const { close } = await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");
    close();
    for (const [target, event] of [[window, "focus"], [window, "online"], [document, "visibilitychange"]] as const) {
      fireEvent(target, new Event(event));
    }
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(asked).toHaveLength(0);
  });

  it("is loaded when asked to", async () => {
    const { user, redirects } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Aggiorna"));
    expect(redirects).toEqual(["reload"]);
  });

  it("is announced again an hour after it was put off", async () => {
    const { user, redirects } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Più tardi"));
    await waitFor(() => expect(message()).not.toBeInTheDocument());

    vi.setSystemTime(new Date(NOW).getTime() + 59 * MINUTE);
    await comeBack();
    expect(message()).not.toBeInTheDocument();

    vi.setSystemTime(new Date(NOW).getTime() + 60 * MINUTE);
    await comeBack();
    expect(message()).toBeInTheDocument();
    expect(redirects).toEqual([]);
  });

  it("is announced at once when it is not the one that was put off", async () => {
    const { user } = await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    await user.click(button("Più tardi"));
    await waitFor(() => expect(message()).not.toBeInTheDocument());

    serveVersion("newest");
    await comeBack();
    expect(message()).toBeInTheDocument();
  });

  it("is not announced any more when the version of the page is put back", async () => {
    await startApp("/login", { loggedIn: false });
    serveVersion("newer");
    await comeBack();
    expect(message()).toBeInTheDocument();

    serveVersion(RUNNING_VERSION);
    await comeBack();
    await waitFor(() => expect(message()).not.toBeInTheDocument());
  });

  it("does not follow a slow answer that is older than another one", async () => {
    await startApp("/login", { loggedIn: false });
    let answer: () => void = () => undefined;
    const slow = new Promise<void>(resolve => { answer = resolve; });
    server.use(http.get("*/index.html", async () => {
      await slow;
      return new HttpResponse("<meta name=\"version\" content=\"newer\">");
    }, { once: true }));
    fireEvent(window, new Event("focus"));

    await comeBack();
    answer();
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(message()).not.toBeInTheDocument();
  });

  it.each([
    ["no answer", () => HttpResponse.error()],
    ["an error", () => new HttpResponse("<meta name=\"version\" content=\"newer\">", { status: 503 })],
    ["a page without a version", () => new HttpResponse("<html></html>")],
    ["an empty version", () => new HttpResponse("<meta name=\"version\" content=\"\">")],
  ])("is not announced after %s", async (_, answer) => {
    await startApp("/login", { loggedIn: false });
    server.use(http.get("*/index.html", answer));
    await comeBack();
    expect(message()).not.toBeInTheDocument();
  });

  it("is not looked for while developing", async () => {
    vi.stubEnv("COMMIT", "");
    await startApp("/login", { loggedIn: false });
    const asked = serveVersion("newer");
    fireEvent(window, new Event("focus"));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(asked).toHaveLength(0);
  });
});

describe("unsaved changes", () => {
  /** Tries to update, and tells whether the app asked for a confirmation. */
  async function asksToConfirm({ user, redirects }: Awaited<ReturnType<typeof startApp>>): Promise<boolean> {
    await user.click(button("Aggiorna"));
    return !redirects.includes("reload");
  }

  it("are not lost without a confirmation", async () => {
    const app = await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Mario Rossi"));
    await app.user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    await findIconButton("Save");
    serveVersion("newer");
    await comeBack();

    expect(await asksToConfirm(app)).toBe(true);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Aggiornare?")).toBeInTheDocument();
    await waitFor(() => expect(message()).not.toBeInTheDocument());
    await app.user.click(dialog.getByRole("button", { name: "No" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(app.redirects).toEqual([]);
    expect(app.store.getState().tiles.data["1-1"].roomId).toBeUndefined();

    await app.user.click(await screen.findByRole("button", { name: "Aggiorna" }));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sì" }));
    expect(app.redirects).toEqual(["reload"]);
  });

  it("are the colours too", async () => {
    const app = await startApp("/app/table");
    await findTile("Mario Rossi");
    act(() => {
      app.store.dispatch({ type: "tiles/setColor", payload: { tileId: "1-1", color: "booking2" } });
    });
    expect(Object.keys(app.store.getState().tiles.colorChanges)).not.toEqual([]);
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(true);
  });

  it("are none after they were saved", async () => {
    const app = await startApp("/app/table");
    fireEvent.contextMenu(await findTile("Mario Rossi"));
    await app.user.click(await screen.findByRole("menuitem", { name: "Rimuovi occupazione" }));
    await app.user.click(await findIconButton("Save"));
    await findMessage("Modifiche salvate!");
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(false);
  });

  it("can be on the ISTAT page, until it is left", async () => {
    const app = await startApp("/app/tools");
    await app.user.click(await screen.findByText("ISTAT"));
    const province = (await screen.findByText("RM", { selector: ".MuiTypography-titleLarge" })).parentElement?.parentElement as HTMLElement;
    expect(app.store.getState().edits.unsaved).toBe(false);

    await app.user.click(iconButton("DeleteOutlineOutlined", province));
    endTransition(province);
    await waitFor(() => expect(app.store.getState().edits.unsaved).toBe(true));
    serveVersion("newer");
    await comeBack();
    expect(await asksToConfirm(app)).toBe(true);
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await app.user.click(iconButton("ArrowBackOutlined"));
    await app.user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sì" }));
    endTransition(screen.getByText("10 presenze precedenti"));
    await waitFor(() => expect(app.path()).toBe("/app/tools"));
    expect(app.store.getState().edits.unsaved).toBe(false);
    expect(await asksToConfirm(app)).toBe(false);
  });
});
