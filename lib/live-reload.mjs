// Live reload over SSE: when an agent edits compositions/*.html or index.html,
// the canvas reloads at the same second.
import { existsSync, watch } from "node:fs";
import { join } from "node:path";

export const sseClients = new Set();
let activeWatchers = [];
let watchDebounce = null;

export function broadcastReload(file) {
  const payload = `event: reload\ndata: ${JSON.stringify({ file, at: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

export function setupProjectWatchers(projectDir) {
  for (const w of activeWatchers) {
    try { w.close(); } catch (_) {}
  }
  activeWatchers = [];

  const trigger = (fname) => {
    const name = String(fname || "");
    if (!name || name.includes("studio-state.json") || name.includes("overrides.json") || name.includes("exports")) return;
    clearTimeout(watchDebounce);
    watchDebounce = setTimeout(() => broadcastReload(name), 180);
  };

  const compsDir = join(projectDir, "compositions");
  if (existsSync(compsDir)) {
    try {
      activeWatchers.push(watch(compsDir, (_ev, fname) => trigger(fname)));
    } catch (_) {}
  }
  const assetsDir = join(projectDir, "assets");
  if (existsSync(assetsDir)) {
    try {
      activeWatchers.push(watch(assetsDir, (_ev, fname) => trigger(fname)));
    } catch (_) {}
  }
  try {
    activeWatchers.push(
      watch(projectDir, (_ev, fname) => {
        if (fname === "index.html") trigger(fname);
      })
    );
  } catch (_) {}
}

