// Finds HyperFrames projects, hooks overrides into them and parses their index.html.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { PARENT_DIR, STUDIO_DIR, WORKSPACE_ROOT } from "./config.mjs";

const SKIP_SCAN = new Set([
  "node_modules",
  ".git",
  ".hyperframes",
  ".thumbnails",
  ".waveform-cache",
  "studio",
  "dist",
  "build",
  "renders",
]);

export function isHyperFramesDir(dir) {
  const idx = join(dir, "index.html");
  if (!existsSync(idx)) return false;
  try {
    const head = readFileSync(idx, "utf8").slice(0, 6000);
    return /data-composition-id|data-duration|data-composition-src/.test(head);
  } catch (_) {
    return false;
  }
}

export function discoverProjects() {
  const found = [];
  const seen = new Set();
  const addProject = (dir) => {
    const abs = resolve(dir);
    if (seen.has(abs) || !existsSync(join(abs, "index.html"))) return;
    seen.add(abs);
    const rel = relative(WORKSPACE_ROOT, abs) || ".";
    // The relative path is unique even when several projects share a folder name.
    const slug = rel === "." || rel.startsWith("..") ? basename(abs) : rel;
    found.push({ slug, dir: abs, rel, mtime: statSync(join(abs, "index.html")).mtimeMs });
  };

  // 1. Si studio/ se copió directamente dentro de un proyecto HyperFrames (../index.html)
  if (isHyperFramesDir(PARENT_DIR)) {
    addProject(PARENT_DIR);
  }

  // 2. Si el comando se ejecuta desde una carpeta de proyecto (cwd/index.html)
  if (isHyperFramesDir(process.cwd())) {
    addProject(process.cwd());
  }

  // 3. Escaneo ligero (profundidad máx. 4) para cualquier carpeta con proyectos HyperFrames
  const scan = (dir, depth) => {
    if (depth > 4) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith(".") || SKIP_SCAN.has(ent.name)) continue;
      const sub = join(dir, ent.name);
      if (isHyperFramesDir(sub)) {
        addProject(sub);
      } else {
        scan(sub, depth + 1);
      }
    }
  };
  scan(WORKSPACE_ROOT, 0);

  // Most recently edited first: it is the default project and tops the selector.
  return found.sort((a, b) => b.mtime - a.mtime);
}

// Makes the project render with the studio's overrides. Returns a list of what it
// changed on disk (empty when nothing changed) so the UI can tell the user.
export function ensureProjectOverridesHook(projectDir) {
  const changes = [];
  const assetsDir = join(projectDir, "assets");
  mkdirSync(assetsDir, { recursive: true });

  const targetJs = join(assetsDir, "apply-overrides.js");
  const sourceJs = join(STUDIO_DIR, "apply-overrides.js");
  const hadJs = existsSync(targetJs);
  if (!hadJs || readFileSync(targetJs, "utf8") !== readFileSync(sourceJs, "utf8")) {
    copyFileSync(sourceJs, targetJs);
    changes.push({ action: hadJs ? "Actualizado" : "Creado", file: "assets/apply-overrides.js", why: "Aplica tus cambios al renderizar" });
  }

  const overridesPath = join(assetsDir, "overrides.json");
  if (!existsSync(overridesPath)) {
    writeFileSync(
      overridesPath,
      JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), elements: {} }, null, 2)
    );
    changes.push({ action: "Creado", file: "assets/overrides.json", why: "Aquí se guardan tus ediciones" });
  }

  const indexPath = join(projectDir, "index.html");
  const indexHtml = readFileSync(indexPath, "utf8");
  if (!indexHtml.includes("assets/apply-overrides.js")) {
    const updated = indexHtml.replace(
      "</head>",
      '    <script src="assets/apply-overrides.js"></script>\n  </head>'
    );
    writeFileSync(indexPath, updated, "utf8");
    changes.push({ action: "Modificado", file: "index.html", why: "Una línea <script> en el <head>" });
  }
  return changes;
}

export function parseProjectIndex(projectDir) {
  const html = readFileSync(join(projectDir, "index.html"), "utf8");
  const durMatch = html.match(/data-duration="([^"]+)"/);
  const duration = durMatch ? Number(durMatch[1]) : 60;
  const wMatch = html.match(/data-width="(\d+)"/);
  const hMatch = html.match(/data-height="(\d+)"/);
  const width = wMatch ? Number(wMatch[1]) : 1080;
  const height = hMatch ? Number(hMatch[1]) : 1920;

  const compRe = /<div\b([^>]*data-composition-src="([^"]+)"[^>]*)>/g;
  const compositions = [];
  let m;
  while ((m = compRe.exec(html)) !== null) {
    const attrs = m[1];
    const src = m[2];
    const getAttr = (name) => {
      const r = attrs.match(new RegExp(`${name}="([^"]+)"`));
      return r ? r[1] : null;
    };
    compositions.push({
      id: getAttr("data-composition-id") || getAttr("id") || src,
      domId: getAttr("id") || getAttr("data-composition-id"),
      src,
      className: getAttr("class") || "",
      start: Number(getAttr("data-start") || 0),
      duration: Number(getAttr("data-duration") || duration),
      trackIndex: Number(getAttr("data-track-index") || 0),
      trackKind: getAttr("data-track-kind") || "",
    });
  }

  const audioTracks = [];
  const audioTagRe = /<audio\b([^>]*)>/gi;
  let am;
  while ((am = audioTagRe.exec(html)) !== null) {
    const attrs = am[1];
    const getAttr = (name) => {
      const r = attrs.match(new RegExp(`${name}="([^"]+)"`, "i"));
      return r ? r[1] : null;
    };
    const src = getAttr("src");
    if (!src) continue;
    const startVal = Number(getAttr("data-start") || 0);
    const durAttr = getAttr("data-duration");
    const volAttr = getAttr("data-volume");
    audioTracks.push({
      id: getAttr("id") || `audio-${audioTracks.length}`,
      src,
      start: Number.isFinite(startVal) ? startVal : 0,
      duration: durAttr !== null && Number.isFinite(Number(durAttr)) ? Number(durAttr) : null,
      volume: volAttr !== null && Number.isFinite(Number(volAttr)) ? Math.max(0, Math.min(1, Number(volAttr))) : 1,
    });
  }
  let audioSrc = audioTracks[0]?.src || null;
  if (!audioSrc) {
    if (existsSync(join(projectDir, "audio-mix.wav"))) {
      audioSrc = "audio-mix.wav";
    } else if (existsSync(join(projectDir, "audio.wav"))) {
      audioSrc = "audio.wav";
    }
    if (audioSrc) {
      audioTracks.push({ id: "a-roll-audio", src: audioSrc, start: 0, duration, volume: 1 });
    }
  }

  // Preservar <link> y <script src="..."> declarados en <head> del proyecto (Google Fonts, GSAP, kit.css, etc.)
  const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  const headInner = headMatch ? headMatch[1] : "";
  const rewriteUrl = (u) => {
    if (!u || u.startsWith("/") || u.startsWith("http://") || u.startsWith("https://") || u.startsWith("data:")) {
      return u;
    }
    return "/project/" + u.replace(/^\.\//, "");
  };
  const headAssets = [];
  const linkRe = /<link\b[^>]*>/gi;
  for (const tag of headInner.match(linkRe) || []) {
    headAssets.push(tag.replace(/href="([^"]+)"/i, (_, u) => `href="${rewriteUrl(u)}"`));
  }
  const scriptRe = /<script\b[^>]*src="([^"]+)"[^>]*><\/script>/gi;
  let hasApplyOverrides = false;
  let sm;
  while ((sm = scriptRe.exec(headInner)) !== null) {
    if (sm[1].includes("apply-overrides.js")) hasApplyOverrides = true;
    headAssets.push(`<script src="${rewriteUrl(sm[1])}"></script>`);
  }
  if (!hasApplyOverrides) {
    headAssets.push(`<script src="/project/assets/apply-overrides.js"></script>`);
  }

  const styleMatches = [...headInner.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
  const baseStyle = styleMatches
    .map((x) => x[1].replace(/url\((['"]?)(?!data:|https?:|\/)([^'")]+)\1\)/gi, (_, q, u) => `url(${q}/project/${u.replace(/^\.\//, "")}${q})`))
    .join("\n");

  const slug =
    discoverProjects().find((p) => resolve(p.dir) === resolve(projectDir))?.slug ||
    (basename(projectDir) === "hyperframes" ? basename(resolve(projectDir, "../..")) : basename(projectDir)) ||
    "hyperframes";

  return { slug, duration, width, height, compositions, audioSrc, audioTracks, headAssets: headAssets.join("\n  "), baseStyle };
}

