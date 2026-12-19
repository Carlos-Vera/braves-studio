// Builds the canvas iframe page: the project's head assets plus the editor runtime.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { STUDIO_DIR } from "./config.mjs";
import { parseProjectIndex } from "./projects.mjs";

const read = (name) => readFileSync(join(STUDIO_DIR, "player", name), "utf8");

export function buildPlayerHtml(projectDir, opts = {}) {
  const info = parseProjectIndex(projectDir);
  const stageW = Math.max(200, Math.min(4096, Math.round(Number(opts.width) || info.width || 1080)));
  const stageH = Math.max(200, Math.min(4096, Math.round(Number(opts.height) || info.height || 1920)));
  const renderMode = Boolean(opts.render);
  const initialTime = Math.max(0, Number(opts.time) || 0);
  const compMetaJson = JSON.stringify(info.compositions);
  // Read on every request so edits to player/ show up on reload without restarting.
  const playerCss = read("player.css");
  const playerJs = read("runtime.js");

  return `<!doctype html>
<html lang="es"${renderMode ? ' class="render-mode"' : ""}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${stageW}, height=${stageH}" />
  ${info.headAssets}
  <style>
    ${info.baseStyle}
    html, body {
      width: ${stageW}px;
      height: ${stageH}px;
      overflow: hidden;
      background: #0a0a0a;
      -webkit-user-select: none;
      user-select: none;
      touch-action: none;
    }
${playerCss}
  </style>
</head>
<body>
  <div id="studio-stage" style="position:relative;width:${stageW}px;height:${stageH}px;overflow:hidden;">
    <div id="layers-host" style="position:absolute;inset:0;"></div>
  </div>
  <div id="hf-safe-guides" class="${renderMode ? "" : "on"}${stageW === 1080 && stageH === 1920 ? "" : " non-reels"}">
    <div class="sg-top"><span class="sg-label">Zona superior IG · No colocar texto (y &lt; 250)</span></div>
    <div class="sg-bot"><span class="sg-label">Controles y descripción IG (y &gt; 1570)</span></div>
    <div class="sg-right"><span class="sg-label">Iconos IG</span></div>
    <div class="sg-safe-frame"></div>
    <div class="sg-mid-v"></div>
  </div>
  <svg id="hf-smart-guides" viewBox="0 0 ${stageW} ${stageH}" width="${stageW}" height="${stageH}" style="position:fixed;inset:0;pointer-events:none;z-index:10000;overflow:visible;"></svg>
  <div id="hf-editor-hover-box"><div id="hf-editor-hover-tag"></div></div>
  <div id="hf-editor-select-layer" style="position:fixed;inset:0;pointer-events:none;z-index:9999;"></div>
  <div id="hf-editor-select-box">
    <div id="hf-editor-select-tag"></div>
    <div id="hf-rotate-stem"></div>
    <button type="button" id="hf-rotate-handle" title="Arrastra para girar (Shift = pasos de 15°)" aria-label="Girar elemento">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>
    </button>
  </div>

  <script>
    window.__timelines = {};
    const COMPOSITIONS = ${compMetaJson};
    const DURATION = ${info.duration};
    const AUDIO_SRC = ${JSON.stringify(renderMode ? null : (info.audioSrc ? "/project/" + info.audioSrc : null))};
    const AUDIO_TRACKS = ${JSON.stringify(renderMode ? [] : (info.audioTracks || []).map((t) => ({ ...t, src: "/project/" + t.src.replace(/^\.\//, "") })))};
    let STAGE_W = ${stageW};
    let STAGE_H = ${stageH};
    const RENDER_MODE = ${renderMode ? "true" : "false"};
    const INITIAL_TIME = ${initialTime};

${playerJs}
  </script>
</body>
</html>`;
}
