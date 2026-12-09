import {createServer} from "node:http";
import {createReadStream, existsSync, statSync} from "node:fs";
import {extname, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";

const directory = fileURLToPath(new URL("./public/", import.meta.url));
const port = Number(process.env.PORT || 4180);
const types = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".webp":"image/webp"};
createServer((req, res) => {
  if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, {Allow:"GET, HEAD"}).end();
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname); }
  catch { return res.writeHead(400).end(); }
  const file = resolve(directory, "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname));
  if (!file.startsWith(resolve(directory) + sep) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end("Page not found");
  res.writeHead(200, {"Content-Type":extname(file) === ".svg" ? "image/svg+xml" : types[extname(file)] || "application/octet-stream", "X-Content-Type-Options":"nosniff"});
  if (req.method === "HEAD") return res.end();
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
}).listen(port, "127.0.0.1", () => console.log("Academic homepage: http://127.0.0.1:" + port + "/"));
