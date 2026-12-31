import { defineConfig, type Plugin, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

// The API on dev refuses requests from other sites, so they go through this server.
// Nothing reaches the police or ISTAT by accident: what is sent there can not be taken back.
const devApi: Record<string, ProxyOptions> = {
  "/api": {
    target: "https://api.calendar-dev.montipallidi.it",
    changeOrigin: true,
    bypass: ({ url }, response) => {
      if (response && /^\/api\/v1\/(police|istat)\b/i.test(url ?? "")) {
        response.writeHead(403, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ message: "Non disponibile durante lo sviluppo" }));
        return url;
      }
    },
  },
};

// While developing, /config.js comes from here. The build has none: it is written where the app is deployed.
function configFile(apiUrl: string): Plugin {
  return {
    name: "config-file",
    configureServer: ({ middlewares }) => {
      middlewares.use("/config.js", (_, response) => {
        response.setHeader("Content-Type", "text/javascript");
        response.end(`window.config = ${JSON.stringify({ apiUrl })};`);
      });
    },
  };
}

// An open page compares its own commit with the one in the live index.html, to tell that there is another version.
function versionTag(commit: string): Plugin {
  return {
    name: "version-tag",
    transformIndexHtml: () => [{ tag: "meta", attrs: { name: "version", content: commit }, injectTo: "head" }],
  };
}

export default defineConfig(({ mode, command }) => {
  const commit = command === "build" ? process.env.COMMIT ?? "local" : "";
  return {
    // every version has its own folder where the app is deployed, and the index.html in the root loads the files of one of them
    base: command === "build" ? `/versions/${commit}/` : "/",
    plugins: [react(), versionTag(commit), configFile(mode === "dev-api" ? "/api/v1" : "http://localhost:5077/api/v1")],
    define: {
      "process.env.COMMIT": JSON.stringify(commit),
      "process.env.VERSION": JSON.stringify(process.env.npm_package_version),
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      proxy: mode === "dev-api" ? devApi : undefined,
    },
    build: {
      // one bundle for the whole app, as it is small
      chunkSizeWarningLimit: 2000,
    },
  };
});
