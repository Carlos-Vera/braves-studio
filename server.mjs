#!/usr/bin/env node
// BravesLab HyperFrames Visual Studio Server: state and routes. The work lives in lib/ and player/.
// Uso: node studio/server.mjs [ruta/al/proyecto] [--port 4325]

import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { INITIAL_PROJECT_ARG, PARENT_DIR, PORT, STUDIO_DIR } from "./lib/config.mjs";
import { isTrustedRequest, readJsonBody, sendJson, serveFile } from "./lib/http.mjs";
import { discoverProjects, ensureProjectOverridesHook, parseProjectIndex } from "./lib/projects.mjs";
import { setupProjectWatchers, sseClients } from "./lib/live-reload.mjs";
import { buildPlayerHtml } from "./lib/player.mjs";
import { detectEngines, runAgentChat } from "./lib/agents.mjs";
import { exportFrameImage, resolveExportDir } from "./lib/export-image.mjs";

let activeProjectDir = INITIAL_PROJECT_ARG
  ? resolve(process.cwd(), INITIAL_PROJECT_ARG)
  : discoverProjects()[0]?.dir || PARENT_DIR;

if (!existsSync(join(activeProjectDir, "index.html"))) {
  console.error(`\nNo se encontró index.html en: ${activeProjectDir}`);
  console.error(`Coloca la carpeta studio/ dentro de tu proyecto HyperFrames (junto a index.html)`);
  console.error(`o pasa la ruta como argumento: node studio/server.mjs ./ruta/al/proyecto\n`);
  process.exit(1);
}

let liveStudioState = {
  project: activeProjectDir,
  time: 0,
  activeSceneId: null,
  selected: null,
  updatedAt: new Date().toISOString(),
};

// Disk changes made to the project that the UI has not shown yet (popup on next /api/project).
let pendingHookChanges = [];

function openProject(dir) {
  activeProjectDir = dir;
  pendingHookChanges = ensureProjectOverridesHook(dir);
  setupProjectWatchers(dir);
}

openProject(activeProjectDir);

const STUDIO_FILES = {
  "/": "studio.html",
  "/studio.html": "studio.html",
  "/studio.css": "studio.css",
  "/studio.js": "studio.js",
  "/assets/braves-studio.png": "assets/braves-studio.png",
  "/assets/braves-favicon-32.png": "assets/braves-favicon-32.png",
  "/assets/braves-icon.png": "assets/braves-icon.png",
  "/favicon.ico": "assets/braves-favicon-32.png",
};

const server = createServer(async (req, res) => {
  if (!isTrustedRequest(req)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);

  if (STUDIO_FILES[pathname]) {
    return serveFile(req, res, join(STUDIO_DIR, STUDIO_FILES[pathname]));
  }

  if (pathname === "/api/project" && req.method === "GET") {
    const info = parseProjectIndex(activeProjectDir);
    const hookChanges = pendingHookChanges;
    pendingHookChanges = [];
    return sendJson(res, 200, {
      slug: info.slug,
      dir: activeProjectDir,
      duration: info.duration,
      width: info.width,
      height: info.height,
      compositions: info.compositions,
      audioSrc: info.audioSrc,
      projects: discoverProjects().map((p) => ({ slug: p.slug, rel: p.rel })),
      hookChanges,
    });
  }

  if (pathname === "/api/switch-project" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const found = discoverProjects().find((p) => p.slug === body.slug);
      if (!found) return sendJson(res, 404, { error: "Proyecto no encontrado" });
      openProject(found.dir);
      return sendJson(res, 200, { ok: true, slug: found.slug });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  if (pathname === "/api/overrides" && req.method === "GET") {
    const p = join(activeProjectDir, "assets", "overrides.json");
    let data = { version: 1, elements: {} };
    if (existsSync(p)) {
      try {
        data = JSON.parse(readFileSync(p, "utf8"));
      } catch (_) {
        data = { version: 1, elements: {} };
      }
    }
    return sendJson(res, 200, data);
  }

  if (pathname === "/api/overrides" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const data = { version: 1, updatedAt: new Date().toISOString(), elements: body.elements || {} };
      writeFileSync(join(activeProjectDir, "assets", "overrides.json"), JSON.stringify(data, null, 2), "utf8");
      return sendJson(res, 200, { ok: true, saved: Object.keys(data.elements).length });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  // Live studio state, so any agent knows which second and element the user is looking at.
  if (pathname === "/api/state" && req.method === "GET") {
    return sendJson(res, 200, liveStudioState);
  }

  if (pathname === "/api/state" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      liveStudioState = {
        project: activeProjectDir,
        time: body.time ?? liveStudioState.time,
        activeSceneId: body.activeSceneId ?? liveStudioState.activeSceneId,
        canvasWidth: body.canvasWidth ?? liveStudioState.canvasWidth,
        canvasHeight: body.canvasHeight ?? liveStudioState.canvasHeight,
        selected: body.selected ?? null,
        updatedAt: new Date().toISOString(),
      };
      const stateFile = join(activeProjectDir, "assets", "studio-state.json");
      writeFileSync(stateFile, JSON.stringify(liveStudioState, null, 2), "utf8");
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  if (pathname === "/api/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    res.write(": connected\n\n");
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  if (pathname === "/api/models" && req.method === "GET") {
    return sendJson(res, 200, { engines: detectEngines() });
  }

  if (pathname === "/api/chat" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      if (!body.message || !String(body.message).trim()) {
        return sendJson(res, 400, { error: "Mensaje vacío" });
      }
      const result = await runAgentChat({
        projectDir: activeProjectDir,
        engine: body.engine || "agy",
        model: body.model || "",
        message: String(body.message).trim(),
        context: body.context || {},
      });
      return sendJson(res, 200, result);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: e.message });
    }
  }

  if (pathname === "/api/export-image" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const result = await exportFrameImage({
        projectDir: activeProjectDir,
        port: PORT,
        time: body.time,
        width: body.width,
        height: body.height,
        format: body.format,
        filename: body.filename,
        quality: body.quality,
      });
      return sendJson(res, 200, result);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: e.message });
    }
  }

  if (pathname.startsWith("/api/exports/") && (req.method === "GET" || req.method === "HEAD")) {
    const base = resolve(resolveExportDir(activeProjectDir));
    const file = pathname.slice("/api/exports/".length);
    const full = resolve(base, file);
    if (full === base || !full.startsWith(base + sep) || !/\.(png|jpe?g|webp)$/i.test(full)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    return serveFile(req, res, full);
  }

  if (pathname === "/project/player.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(
      buildPlayerHtml(activeProjectDir, {
        width: url.searchParams.get("w"),
        height: url.searchParams.get("h"),
        render: url.searchParams.get("render") === "1",
        time: url.searchParams.get("t"),
      })
    );
    return;
  }

  if (pathname.startsWith("/project/")) {
    const base = resolve(activeProjectDir);
    const full = resolve(base, pathname.slice("/project/".length));
    if (full !== base && !full.startsWith(base + sep)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    return serveFile(req, res, full);
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  const info = parseProjectIndex(activeProjectDir);
  console.log(`\nBravesLab HyperFrames Visual Studio`);
  console.log(`  URL:      http://localhost:${PORT}`);
  console.log(`  Proyecto: ${info.slug} (${info.duration}s)`);
  console.log(`  Carpeta:  ${activeProjectDir}\n`);
});
