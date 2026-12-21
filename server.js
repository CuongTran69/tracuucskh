import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SHEET_ID } from "./lib/fallback.js";
import { isValidSheetId, loadQaData } from "./lib/sheets.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};

function send(res, status, body, headers = {}) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body);
  res.writeHead(status, {
    "Content-Length": payload.length,
    ...headers,
  });
  res.end(payload);
}

function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
}

function safePublicPath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded === "/" ? "/index.html" : decoded;
  const resolved = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!resolved.startsWith(PUBLIC_DIR)) return null;
  return resolved;
}

async function handleApi(req, res, url) {
  if (url.pathname !== "/api/qa") {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const sheetIdParam = url.searchParams.get("sheetId") || DEFAULT_SHEET_ID;
  const sheetName = url.searchParams.has("sheet") ? url.searchParams.get("sheet") : undefined;
  const gid = url.searchParams.get("gid") || undefined;
  const bypassCache =
    url.searchParams.get("refresh") === "1" || url.searchParams.get("nocache") === "1";

  if (!isValidSheetId(sheetIdParam)) {
    sendJson(res, 400, {
      source: "fallback",
      error: "Sheet ID không hợp lệ",
    });
    return;
  }

  const payload = await loadQaData({
    sheetId: sheetIdParam,
    sheetName,
    gid,
    bypassCache,
  });
  sendJson(res, 200, payload);
}

function serveStatic(req, res, url) {
  const filePath = safePublicPath(url.pathname);
  if (!filePath) {
    send(res, 403, "Forbidden", { "Content-Type": "text/plain; charset=utf-8" });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (url.pathname !== "/" && !path.extname(url.pathname)) {
        fs.readFile(path.join(PUBLIC_DIR, "index.html"), (indexErr, indexData) => {
          if (indexErr) {
            send(res, 404, "Not found", { "Content-Type": "text/plain; charset=utf-8" });
            return;
          }
          send(res, 200, indexData, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          });
        });
        return;
      }
      send(res, 404, "Not found", { "Content-Type": "text/plain; charset=utf-8" });
      return;
    }

    const ext = path.extname(filePath);
    send(res, 200, data, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=60",
    });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, 500, { error: "Internal server error", detail: String(error?.message || error) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Kho Tra Cứu CSKH đang chạy tại http://127.0.0.1:${PORT}`);
});
