// Runs the site without Vercel: static files plus the rewrite function.
// Used by `npm run dev` and by the Docker image.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "./api/rewrite.js";

const PUBLIC = fileURLToPath(new URL("./public/", import.meta.url));
const PORT = process.env.PORT || 3000;
const MAX_BODY = 10_000;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

async function rewrite(req, res) {
  req.setEncoding("utf8");
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY) {
      res.writeHead(413, { "content-type": "application/json", connection: "close" });
      return res.end('{"error":"That request is too large."}');
    }
  }
  try { req.body = JSON.parse(raw); } catch { req.body = {}; }
  // The two helpers Vercel adds to a response.
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body)); };
  return handler(req, res);
}

async function file(path, res) {
  const target = normalize(join(PUBLIC, path === "/" ? "index.html" : path));
  if (!target.startsWith(PUBLIC)) { res.statusCode = 404; return res.end("Not found"); }
  try {
    const body = await readFile(target);
    res.setHeader("content-type", TYPES[extname(target)] ?? "application/octet-stream");
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
}

http.createServer(async (req, res) => {
  try {
    const path = req.url.split("?")[0];
    await (path === "/api/rewrite" ? rewrite(req, res) : file(path, res));
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  }
}).listen(PORT, () => console.log(`Preflight is on http://localhost:${PORT}`));

process.on("SIGTERM", () => process.exit(0)); // so `docker stop` is quick
