// Serves a built site the way CloudFront does: its files in the folder of its version, index.html for every other path.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const [root = "dist", port = "4173"] = process.argv.slice(2);
const site = resolve(root);
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2",
};

if (!existsSync(join(site, "index.html"))) {
  console.error(`There is no site in ${site}: build it first`);
  process.exit(1);
}

const [, version] = readFileSync(join(site, "index.html"), "utf8").match(/<meta name="version" content="([^"]+)">/);
const folder = `/versions/${version}/`;

createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  if (pathname === "/config.js") {
    response.writeHead(200, { "Content-Type": types[".js"] });
    response.end('window.config = { apiUrl: "/api/v1" };');
    return;
  }
  if (pathname === "/dist/bundle.js") {
    response.writeHead(200, { "Content-Type": types[".js"], "Cache-Control": "no-cache" });
    createReadStream(join(site, "reload.js")).pipe(response);
    return;
  }
  let file = normalize(join(site, decodeURIComponent(pathname.slice(folder.length))));
  if (!pathname.startsWith(folder) || !file.startsWith(site) || !existsSync(file) || !statSync(file).isFile()) {
    file = join(site, "index.html");
  }
  response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(response);
}).listen(Number(port), "127.0.0.1");
