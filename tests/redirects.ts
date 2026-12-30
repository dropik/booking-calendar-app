import { vi } from "vitest";

/** Collects the addresses the app sends the whole page to, until the end of the test: jsdom can not leave the page. */
export function trackRedirects(): string[] {
  const redirects: string[] = [];
  vi.stubGlobal("location", new Proxy(document.location, {
    get: (target, key) => Reflect.get(target, key, target),
    set: (_, key, value) => {
      redirects.push(`${key.toString()}: ${value}`);
      return true;
    },
  }));
  return redirects;
}
