/** The commit this page was built from. Empty while developing. */
export const runningVersion = process.env.COMMIT ?? "";

/** The commit that new visitors get now, or nothing if it can not be told. */
export async function getLiveVersion(): Promise<string | undefined> {
  try {
    const response = await fetch(`${window.location.origin}/index.html`, { cache: "no-store" });
    if (!response.ok) {
      return undefined;
    }
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    return page.querySelector<HTMLMetaElement>("meta[name=version]")?.content || undefined;
  } catch {
    // without a connection: the next check will tell
    return undefined;
  }
}
