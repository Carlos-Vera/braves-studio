// Detects installed AI CLIs and runs one on the active project from the chat panel.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join, relative } from "node:path";
import { homedir } from "node:os";
import { WORKSPACE_ROOT } from "./config.mjs";

function findBin(name, extraCandidates = []) {
  const home = homedir();
  const pathDirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
  const commonDirs = [
    join(home, ".local/bin"),
    join(home, "Library/pnpm/bin"),
    join(home, ".claude/local"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    ...pathDirs,
  ];
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const p of extraCandidates) {
    if (p && existsSync(p)) return p;
  }
  for (const dir of commonDirs) {
    for (const ext of exts) {
      const candidate = join(dir, name + ext);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

let cachedModels = null;
export function detectEngines() {
  const engines = [];
  const agyPath = findBin("agy");
  const geminiPath = findBin("gemini");
  const claudePath = findBin("claude");

  if (agyPath) {
    let models = cachedModels;
    if (!models) {
      models = [
        { id: "", label: "Predeterminado (Antigravity)" },
        { id: "gemini-4-neon-high", label: "Gemini 4 Neon (High)" },
        { id: "gemini-4-carbon-medium", label: "Gemini 4 Carbon (Medium)" },
        { id: "claude-sonnet-5-5-medium", label: "Claude Sonnet 5.5 (Medium)" },
        { id: "claude-opus-5-5-medium", label: "Claude Opus 5.5 (Medium)" },
      ];
      try {
        const out = execFileSync(agyPath, ["models"], { encoding: "utf8", timeout: 8000 });
        const parsed = out
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.includes("\t"))
          .map((l) => {
            const [id, label] = l.split("\t");
            return { id: id.trim(), label: label.trim() };
          });
        if (parsed.length) {
          models = [{ id: "", label: "Predeterminado (Antigravity)" }, ...parsed];
        }
      } catch (_) {}
      cachedModels = models;
    }
    engines.push({ id: "agy", name: "Antigravity CLI (edita archivos)", path: agyPath, models });
  }

  if (geminiPath) {
    engines.push({
      id: "gemini",
      name: "Gemini CLI",
      path: geminiPath,
      models: [{ id: "", label: "Gemini CLI (default)" }],
    });
  }

  if (claudePath) {
    engines.push({
      id: "claude",
      name: "Claude Code CLI",
      path: claudePath,
      models: [{ id: "", label: "Claude Code (default)" }],
    });
  }

  if (process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    engines.push({
      id: "antigravity-ide",
      name: "Antigravity IDE (nueva conversación)",
      models: [
        { id: "pro", label: "Pro" },
        { id: "flash", label: "Flash" },
      ],
    });
  }

  return engines;
}

export function runAgentChat({ projectDir: activeProjectDir, engine, model, message, context }) {
  return new Promise((resolvePromise) => {
    const relProject = activeProjectDir.startsWith(WORKSPACE_ROOT)
      ? relative(WORKSPACE_ROOT, activeProjectDir) || "."
      : activeProjectDir;

    const overridesPath = join(activeProjectDir, "assets", "overrides.json");
    let overridesSummary = "{}";
    if (existsSync(overridesPath)) {
      try {
        const ov = JSON.parse(readFileSync(overridesPath, "utf8"));
        overridesSummary = JSON.stringify(ov.elements || {});
      } catch (_) {}
    }

    const contextBlock = [
      "Eres el asistente de edición en vivo del BravesLab HyperFrames Visual Studio.",
      "Responde siempre en español, de forma concisa, y aplica los cambios directamente en los archivos del proyecto.",
      `Proyecto HyperFrames activo: ${relProject}`,
      `Ruta absoluta: ${activeProjectDir}`,
      context?.activeSceneId ? `Escena activa: ${context.activeSceneId} (compositions/${context.activeSceneId}.html)` : null,
      typeof context?.time === "number" ? `Segundo exacto en pantalla: ${context.time.toFixed(2)}s` : null,
      context?.canvasWidth && context?.canvasHeight ? `Lienzo activo: ${context.canvasWidth}x${context.canvasHeight}px` : null,
      context?.selected
        ? `Elemento seleccionado en el canvas:\n  - Selector: ${context.selected.selector}\n  - Composición: ${context.selected.compId}\n  - Tipo: ${context.selected.kind}\n  - Texto actual: ${JSON.stringify(context.selected.text)}\n  - Rect (${context.canvasWidth || 1080}x${context.canvasHeight || 1920}): ${JSON.stringify(context.selected.rect)}\n  - Estilos computados: ${JSON.stringify({
            fontSize: context.selected.computed?.fontSize,
            fontWeight: context.selected.computed?.fontWeight,
            color: context.selected.computed?.color,
            top: context.selected.computed?.top,
            left: context.selected.computed?.left,
          })}`
        : "Elemento seleccionado: ninguno",
      `Overrides manuales del usuario (assets/overrides.json): ${overridesSummary.slice(0, 1800)}`,
      "Si el proyecto tiene AGENTS.md o CLAUDE.md, sigue sus reglas. Edita directamente los archivos en compositions/ o assets/overrides.json con las herramientas de lectura/edición de archivos (sin renderizar ni lanzar comandos largos).",
      "",
      "Petición del usuario:",
      message,
    ]
      .filter(Boolean)
      .join("\n");

    const engines = detectEngines();
    const eng = engines.find((e) => e.id === engine) || engines[0];
    if (!eng) {
      return resolvePromise({
        ok: false,
        error: "No se detectó ningún CLI de IA instalado (agy, gemini, claude).",
      });
    }

    if (eng.id === "antigravity-ide") {
      const body = JSON.stringify({
        projectId: process.env.ANTIGRAVITY_PROJECT_ID || undefined,
        title: `Studio HyperFrames: ${message.slice(0, 48)}`,
        model: model || "pro",
        tags: ["hyperframes-studio"],
        prompt: [{ text: contextBlock }],
      });
      fetch(`http://${process.env.ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/CreateConversation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "x-antigravity-csrf-token": process.env.ANTIGRAVITY_CSRF_TOKEN,
        },
        body,
      })
        .then((r) => r.json())
        .then((data) => {
          const cid = data?.conversation?.id || "";
          resolvePromise({
            ok: true,
            reply: `Conversación enviada a Antigravity IDE${cid ? ` (ID: ${cid})` : ""}. Cuando termine, pulsa «Recargar» para ver los cambios.`,
            reload: false,
          });
        })
        .catch((err) => resolvePromise({ ok: false, error: String(err) }));
      return;
    }

    let cmd = eng.path;
    let cmdArgs = [];
    if (eng.id === "agy") {
      cmdArgs = ["--dangerously-skip-permissions", "--output-format", "text"];
      if (model) cmdArgs.push("--model", model);
      cmdArgs.push("--print", contextBlock);
    } else if (eng.id === "gemini") {
      cmdArgs = ["-p", contextBlock, "--yolo"];
    } else if (eng.id === "claude") {
      cmdArgs = ["-p", contextBlock, "--permission-mode", "acceptEdits"];
    }

    const child = spawn(cmd, cmdArgs, {
      cwd: WORKSPACE_ROOT,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, 180000);

    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (err) => {
      clearTimeout(timer);
      resolvePromise({ ok: false, error: err.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const reply = stdout.trim() || stderr.trim() || (code === 0 ? "Cambios aplicados." : `El agente terminó con código ${code}.`);
      resolvePromise({
        ok: code === 0,
        reply,
        reload: true,
      });
    });
  });
}
