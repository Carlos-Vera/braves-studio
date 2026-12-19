// HTTP helpers: request guard, JSON in/out and static files with Range support.
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname } from "node:path";
import { MIME, PORT } from "./config.mjs";

const LOCAL_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);

// Blocks other websites (CSRF) and DNS rebinding from reaching the API:
// /api/chat runs AI agents with write access to the repo.
export function isTrustedRequest(req) {
  if (!LOCAL_HOSTS.has(req.headers.host || "")) return false;
  const origin = req.headers.origin;
  if (!origin) return req.method === "GET" || req.method === "HEAD";
  try {
    return LOCAL_HOSTS.has(new URL(origin).host);
  } catch (_) {
    return false;
  }
}

export function readJsonBody(req) {
  return new Promise((resolvePromise, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 5e6) req.destroy();
    });
    req.on("end", () => {
      try {
        resolvePromise(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

export function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

export function serveFile(req, res, filePath) {
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const total = statSync(filePath).size;
  const contentType = MIME[extname(filePath).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.writeHead(416, { "Content-Range": `bytes */${total}` });
      res.end();
      return;
    }
    let start = match[1] === "" ? 0 : parseInt(match[1], 10);
    let end = match[2] === "" ? total - 1 : parseInt(match[2], 10);
    if (match[1] === "" && match[2] !== "") {
      start = Math.max(0, total - parseInt(match[2], 10));
      end = total - 1;
    }
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.writeHead(416, { "Content-Range": `bytes */${total}` });
      res.end();
      return;
    }
    end = Math.min(end, total - 1);
    res.writeHead(206, {
      "Content-Type": contentType,
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Content-Length": String(total),
    "Cache-Control": "no-store",
  });
  if (req.method === "HEAD") return res.end();
  createReadStream(filePath).pipe(res);
}
