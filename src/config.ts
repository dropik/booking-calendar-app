/** What differs from one environment to another. It comes from /config.js, so that every environment runs the same bundle. */
export type Config = {
  apiUrl: string,
};

declare global {
  interface Window {
    config?: Config;
  }
}

if (!window.config?.apiUrl) {
  throw new Error("/config.js does not tell the address of the API");
}

export const config: Config = window.config;
