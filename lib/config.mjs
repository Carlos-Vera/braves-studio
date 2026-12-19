// Paths, CLI arguments and static constants shared by every module.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const STUDIO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PARENT_DIR = resolve(STUDIO_DIR, "..");
// Projects are searched from where the command runs (the user's project or workspace root).
export const WORKSPACE_ROOT = process.cwd();

function parseArgs(argv) {
  let port = Number(process.env.STUDIO_PORT || process.env.PORT || 4325) || 4325;
  let projectArg = null;
  for (let i = 0; i < argv.length; i++) {
    if ((argv[i] === "--port" || argv[i] === "-p") && argv[i + 1]) {
      port = Number(argv[++i]) || 4325;
    } else if (argv[i].startsWith("--port=")) {
      port = Number(argv[i].split("=")[1]) || 4325;
    } else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(`
BravesLab HyperFrames Visual Studio (portable, sin dependencias)

Uso:
  node studio/server.mjs [ruta/al/proyecto] [--port 4325]

Ejemplos:
  node studio/server.mjs                  # Autodetecta ../index.html o proyectos en el workspace
  node studio/server.mjs ./mi-video       # Abre un proyecto concreto
  node studio/server.mjs --port 4400      # Usa otro puerto
`);
      process.exit(0);
    } else if (!argv[i].startsWith("--")) {
      projectArg = argv[i];
    }
  }
  return { port, projectArg };
}

export const { port: PORT, projectArg: INITIAL_PROJECT_ARG } = parseArgs(process.argv.slice(2));

export const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
};
