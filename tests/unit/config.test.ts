import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("configuration", () => {
  const original = window.config;

  beforeEach(() => vi.resetModules());
  afterEach(() => { window.config = original; });

  it("comes from the page", async () => {
    window.config = { apiUrl: "https://api.example.com/api/v1" };
    expect((await import("../../src/config")).config.apiUrl).toBe("https://api.example.com/api/v1");
  });

  it.each([undefined, { apiUrl: "" }])("stops the app when it is %j", async (value) => {
    window.config = value;
    await expect(import("../../src/config")).rejects.toThrow("/config.js");
  });
});
