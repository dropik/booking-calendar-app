import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// the API that each mode talks to: vite --mode <name>
const API_URLS: Record<string, string> = {
  development: "https://localhost:44346/api/v1",
  netcore: "http://localhost:5077/api/v1",
  test: "/api/v1",
  dev: "https://bz47zbi0rb.execute-api.eu-central-1.amazonaws.com/Dev/api/v1",
  production: "https://bz47zbi0rb.execute-api.eu-central-1.amazonaws.com/Prod/api/v1",
};

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: {
    "process.env.API_URL": JSON.stringify(API_URLS[mode]),
    "process.env.VERSION": JSON.stringify(process.env.npm_package_version),
  },
  server: { host: "0.0.0.0", port: 3000 },
  build: {
    // one bundle for the whole app, as it is small
    chunkSizeWarningLimit: 2000,
  },
}));
