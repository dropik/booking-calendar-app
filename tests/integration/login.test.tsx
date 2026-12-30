import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { startApp } from "./app";

describe("login", () => {
  it("opens the calendar after a successful login", async () => {
    const { user, api, path } = await startApp("/", { loggedIn: false });
    expect(path()).toBe("/login");

    await user.type(screen.getByLabelText("Username"), "reception");
    await user.type(screen.getByLabelText("Password"), "fake-password");
    await user.click(screen.getByRole("button", { name: "Log-in" }));

    expect(await screen.findByText("Ciao, Reception!")).toBeInTheDocument();
    expect(api.callsTo("POST", "auth/token")[0].body).toEqual({ username: "reception", password: "fake-password" });
    await waitFor(() => expect(path()).toBe("/app/table"));
    expect(window.localStorage.getItem("accessToken")).toBe("access-1");
    expect(window.localStorage.getItem("refreshToken")).toBe("refresh-1");
  });
});
