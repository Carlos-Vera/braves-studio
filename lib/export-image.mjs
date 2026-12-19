// Exports a pixel-exact PNG or JPG of the current studio frame using local headless Chrome.
// Zero npm dependencies: relies on the system browser already installed on the machine.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { WORKSPACE_ROOT } from "./config.mjs";

export function resolveExportDir(projectDir) {
  const abs = resolve(projectDir);
  const parent = dirname(abs);
  // If project lives in <slug>/fuentes/<project> (e.g. finales/<slug>/fuentes/hyperframes),
  // export directly into <slug>/ so covers and carousel slides land next to video.mp4.
  if (basename(parent).toLowerCase() === "fuentes") {
    return dirname(parent);
  }
  return join(abs, "exports");
}

function findChromeBin() {
  const candidates = [
    process.env.BRAVES_STUDIO_CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function runCmd(bin, args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr;
        err.stdout = stdout;
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

function sanitizeBaseName(raw, fallback) {
  const cleaned = String(raw || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return cleaned || fallback;
}

export async function exportFrameImage({
  projectDir,
  port,
  time = 0,
  width = 1080,
  height = 1920,
  format = "png",
  filename = "",
  quality = 92,
}) {
  const chrome = findChromeBin();
  if (!chrome) {
    throw new Error("No se encontró Chrome/Chromium instalado para exportar imágenes. Define BRAVES_STUDIO_CHROME si está en otra ruta.");
  }

  const w = Math.max(200, Math.min(4096, Math.round(Number(width) || 1080)));
  const h = Math.max(200, Math.min(4096, Math.round(Number(height) || 1920)));
  const t = Math.max(0, Number(time) || 0);
  const fmt = String(format).toLowerCase() === "jpg" || String(format).toLowerCase() === "jpeg" ? "jpg" : "png";
  const q = Math.max(50, Math.min(100, Math.round(Number(quality) || 92)));

  const exportsDir = resolveExportDir(projectDir);
  mkdirSync(exportsDir, { recursive: true });

  const stamp = t.toFixed(2).replace(".", "s");
  const baseName = sanitizeBaseName(filename, `frame-${stamp}-${w}x${h}`);
  const outName = `${baseName}.${fmt}`;
  const outPath = join(exportsDir, outName);

  const workDir = mkdtempSync(join(tmpdir(), "braves-studio-export-"));
  const profileDir = join(workDir, "profile");
  const tmpPng = join(workDir, "capture.png");

  try {
    const url = `http://127.0.0.1:${port}/project/player.html?render=1&t=${encodeURIComponent(t.toFixed(3))}&w=${w}&h=${h}`;
    await runCmd(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--autoplay-policy=no-user-gesture-required",
        `--user-data-dir=${profileDir}`,
        `--window-size=${w},${h}`,
        "--virtual-time-budget=2500",
        `--screenshot=${tmpPng}`,
        url,
      ],
      45000
    );

    if (!existsSync(tmpPng)) {
      throw new Error("Chrome no generó la captura del fotograma.");
    }

    if (fmt === "png") {
      renameSync(tmpPng, outPath);
    } else {
      // Convert PNG -> JPG with macOS sips or ffmpeg (zero npm deps)
      let converted = false;
      if (process.platform === "darwin" && existsSync("/usr/bin/sips")) {
        try {
          await runCmd("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", String(q), tmpPng, "--out", outPath], 15000);
          converted = existsSync(outPath);
        } catch (_) {}
      }
      if (!converted) {
        try {
          const qv = Math.max(2, Math.min(12, Math.round(31 - (q / 100) * 29)));
          await runCmd("ffmpeg", ["-y", "-i", tmpPng, "-q:v", String(qv), outPath], 15000);
          converted = existsSync(outPath);
        } catch (_) {}
      }
      if (!converted) {
        // Fallback to PNG so export never fails if neither sips nor ffmpeg exists
        const fallbackName = `${baseName}.png`;
        const fallbackPath = join(exportsDir, fallbackName);
        renameSync(tmpPng, fallbackPath);
        return {
          ok: true,
          file: fallbackName,
          relPath: relative(WORKSPACE_ROOT, fallbackPath) || fallbackName,
          path: fallbackPath,
          url: `/api/exports/${encodeURIComponent(fallbackName)}`,
          width: w,
          height: h,
          format: "png",
          bytes: statSync(fallbackPath).size,
          note: "Exportado en PNG (no se encontró sips/ffmpeg para convertir a JPG).",
        };
      }
    }

    return {
      ok: true,
      file: outName,
      relPath: relative(WORKSPACE_ROOT, outPath) || outName,
      path: outPath,
      url: `/api/exports/${encodeURIComponent(outName)}`,
      width: w,
      height: h,
      format: fmt,
      bytes: statSync(outPath).size,
    };
  } finally {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch (_) {}
  }
}
