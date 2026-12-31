import { vi } from "vitest";

/** Collects the addresses the app sends the whole page to, and "reload" when it loads the page again, until the end of the test: jsdom can not leave the page. */
export function trackRedirects(): string[] {
  const redirects: string[] = [];
  const address = document.location;
  vi.stubGlobal("location", new Proxy({}, {
    get: (_, key) => key === "reload" ? () => redirects.push("reload") : Reflect.get(address, key, address),
    set: (_, key, value) => {
      redirects.push(`${key.toString()}: ${value}`);
      return true;
    },
  }));
  return redirects;
}
