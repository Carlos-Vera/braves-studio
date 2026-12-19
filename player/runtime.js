// Runs inside the studio canvas iframe. COMPOSITIONS, DURATION and AUDIO_SRC are injected before it.
// Project conventions (see README): any HyperFrames project works; these opt-in hooks refine selection.
//   composition host .backdrop-host or data-track-kind="background" -> background, never selectable
//   composition id "captions" or data-track-kind="captions"         -> captions track (.cap-row lines, .cap-w words)
//   [data-studio-ignore]                                             -> never selectable
//   [data-studio-group]                                              -> selected as one unit (e.g. a ticker)
const MEDIA_SELECTOR = "img,svg,video,picture,canvas";
const IGNORE_SELECTOR = "[data-studio-ignore]";
const GROUP_SELECTOR = "[data-studio-group]";
const CAPTION_WRAPPERS = ["comp-root", "cap-stage", "cap-group", "cap-lettering"];
const isBackgroundComp = (comp) => /\bbackdrop-host\b/.test(comp.className || "") || comp.trackKind === "background";
const isCaptionsComp = (comp) => comp.id === "captions" || comp.trackKind === "captions";
const editableLayers = () => [...document.querySelectorAll(".hf-layer.active")].filter((l) => !l.dataset.background);
const isWrapper = (el) => CAPTION_WRAPPERS.some((c) => el.classList.contains(c)) || Boolean(el.closest(IGNORE_SELECTOR));
// An element worth listing/selecting: named, grouped, text-bearing or media-bearing.
function isEditableBlock(el) {
  if (el.matches("style, script, template") || el.parentElement?.closest("svg")) return false;
  if (el.id || el.matches(GROUP_SELECTOR) || el.matches(MEDIA_SELECTOR)) return true;
  if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return true;
  return Boolean(el.querySelector(":scope > img, :scope > svg, :scope > video"));
}

// Single source of truth for what an element is; the layers list and the inspector both use it.
function elementKind(el) {
  if (el.classList.contains("cap-w")) return "caption-word";
  if (el.classList.contains("cap-row")) return "caption-row";
  if (
    el.matches(MEDIA_SELECTOR) ||
    el.querySelector(":scope > img, :scope > video")
  ) return "image";
  if (el.textContent.trim() && !el.querySelector(MEDIA_SELECTOR)) return "text";
  return "box";
}

const layersHost = document.getElementById("layers-host");
const hoverBox = document.getElementById("hf-editor-hover-box");
const hoverTag = document.getElementById("hf-editor-hover-tag");
const selectLayer = document.getElementById("hf-editor-select-layer");
const selectBox = document.getElementById("hf-editor-select-box");
const selectTag = document.getElementById("hf-editor-select-tag");
const rotateHandle = document.getElementById("hf-rotate-handle");
const safeGuides = document.getElementById("hf-safe-guides");
const smartGuidesSvg = document.getElementById("hf-smart-guides");
const marqueeBox = (() => {
  let el = document.getElementById("hf-marquee-box");
  if (!el) {
    el = document.createElement("div");
    el.id = "hf-marquee-box";
    document.body.appendChild(el);
  }
  return el;
})();

let snapEnabled = true;

let currentTime = 0;
let selectedEl = null;
let selectedSelector = null;
let selectedEls = [];
let mountedLayers = [];
let audioEl = null;
let audioTracks = [];
let audioMuted = false;
let isPlaying = false;
let rafId = null;
let playStartWall = 0;
let playStartTime = 0;
let desiredAudioTime = 0;
let lastAudioResyncWall = 0;

function getTrackEnd(tr) {
  if (typeof tr.duration === "number" && Number.isFinite(tr.duration)) {
    return tr.start + tr.duration;
  }
  const elDur = tr.el && Number.isFinite(tr.el.duration) ? tr.el.duration : DURATION;
  return tr.start + elDur;
}

function syncAudioTime(t) {
  desiredAudioTime = Math.max(0, Math.min(DURATION, Number(t) || 0));
  for (const tr of audioTracks) {
    const el = tr.el;
    if (!el || el.readyState < 1) continue;
    const local = desiredAudioTime - tr.start;
    const endT = getTrackEnd(tr);
    try {
      if (local < 0 || desiredAudioTime >= endT) {
        if (!el.paused) el.pause();
        el.currentTime = Math.max(0, Math.min(el.duration || 0, local < 0 ? 0 : (el.duration || 0)));
      } else {
        el.currentTime = Math.max(0, Math.min(el.duration || DURATION, local));
      }
    } catch (_) {}
  }
}

function syncSecondaryTracksPlayback(elapsed) {
  for (const tr of audioTracks) {
    if (tr.el === audioEl) continue;
    const el = tr.el;
    const local = elapsed - tr.start;
    const endT = getTrackEnd(tr);
    const active = local >= 0 && elapsed < endT;
    if (active) {
      if (el.paused) {
        if (el.readyState >= 1) {
          try { el.currentTime = Math.max(0, Math.min(el.duration || DURATION, local)); } catch (_) {}
        }
        const p = el.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else if (!el.seeking && el.readyState >= 2 && Math.abs(el.currentTime - local) > 0.25) {
        try { el.currentTime = Math.max(0, Math.min(el.duration || DURATION, local)); } catch (_) {}
      }
    } else if (!el.paused) {
      el.pause();
    }
  }
}

function createAudioTrack(spec) {
  const el = new Audio(spec.src);
  el.preload = "auto";
  el.volume = Math.max(0, Math.min(1, Number.isFinite(spec.volume) ? spec.volume : 1));
  el.muted = audioMuted;
  const tr = {
    id: spec.id || "",
    src: spec.src,
    el,
    start: Number.isFinite(spec.start) ? spec.start : 0,
    duration: typeof spec.duration === "number" && Number.isFinite(spec.duration) ? spec.duration : null,
    volume: el.volume,
  };
  el.addEventListener("loadedmetadata", () => {
    const target = isPlaying
      ? Math.min(DURATION, playStartTime + (performance.now() - playStartWall) / 1000)
      : desiredAudioTime;
    const local = target - tr.start;
    try {
      if (local >= 0 && target < getTrackEnd(tr)) {
        el.currentTime = Math.max(0, Math.min(el.duration || DURATION, local));
      }
    } catch (_) {}
  });
  return tr;
}

const rawAudioTracks = (typeof AUDIO_TRACKS !== "undefined" && Array.isArray(AUDIO_TRACKS) && AUDIO_TRACKS.length)
  ? AUDIO_TRACKS
  : (AUDIO_SRC ? [{ id: "a-roll-audio", src: AUDIO_SRC, start: 0, duration: DURATION, volume: 1 }] : []);

audioTracks = rawAudioTracks.map(createAudioTrack);
audioEl = (audioTracks.find((tr) => tr.start === 0) || audioTracks[0] || {}).el || null;

// Hot-reload fallback: if the server predates AUDIO_TRACKS, discover extra <audio> tags from /project/index.html
if (!RENDER_MODE && typeof AUDIO_TRACKS === "undefined") {
  fetch("/project/index.html?t=" + Date.now())
    .then((r) => (r.ok ? r.text() : ""))
    .then((html) => {
      if (!html) return;
      const doc = new DOMParser().parseFromString(html, "text/html");
      const seen = new Set(audioTracks.map((tr) => tr.src));
      for (const node of doc.querySelectorAll("audio[src]")) {
        const rawSrc = node.getAttribute("src") || "";
        if (!rawSrc) continue;
        const src = rawSrc.startsWith("/") || /^https?:\/\//i.test(rawSrc)
          ? rawSrc
          : "/project/" + rawSrc.replace(/^\.\//, "");
        if (seen.has(src)) continue;
        seen.add(src);
        const startVal = Number(node.getAttribute("data-start") || 0);
        const durAttr = node.getAttribute("data-duration");
        const volAttr = node.getAttribute("data-volume");
        const tr = createAudioTrack({
          id: node.id || `audio-${audioTracks.length}`,
          src,
          start: Number.isFinite(startVal) ? startVal : 0,
          duration: durAttr !== null && Number.isFinite(Number(durAttr)) ? Number(durAttr) : null,
          volume: volAttr !== null && Number.isFinite(Number(volAttr)) ? Number(volAttr) : 1,
        });
        audioTracks.push(tr);
        if (!audioEl) audioEl = tr.el;
      }
    })
    .catch(() => {});
}

async function mountAll() {
  for (const comp of COMPOSITIONS) {
    const res = await fetch("/project/" + comp.src + "?t=" + Date.now());
    const text = await res.text();
    const doc = new DOMParser().parseFromString(text, "text/html");
    const tpl = doc.querySelector("template");
    if (!tpl) continue;

    const layer = document.createElement("div");
    layer.className = "hf-layer " + comp.className;
    layer.id = "layer-" + comp.id;
    layer.dataset.compId = comp.id;
    layer.dataset.start = comp.start;
    layer.dataset.duration = comp.duration;
    if (isBackgroundComp(comp)) layer.dataset.background = "1";
    if (isCaptionsComp(comp)) layer.dataset.captions = "1";
    const isThread = /\bthread-host\b/.test(comp.className || "");
    layer.style.zIndex = layer.dataset.captions ? "50" : layer.dataset.background ? "1" : isThread ? "42" : "10";

    const frag = tpl.content.cloneNode(true);
    const styles = [...frag.querySelectorAll("style")];
    const scripts = [...frag.querySelectorAll("script")];
    scripts.forEach((s) => s.remove());

    const rootDiv = frag.querySelector("#root");
    if (rootDiv) {
      rootDiv.id = "comp-root-" + comp.id;
      rootDiv.classList.add("comp-root");
    }
    for (const st of styles) {
      st.textContent = st.textContent.replace(/#root\b/g, "#comp-root-" + comp.id);
    }

    // Asegurar que las rutas relativas de imagenes apunten a /project/
    for (const img of frag.querySelectorAll("img[src]")) {
      const s = img.getAttribute("src");
      if (s && !s.startsWith("/") && !s.startsWith("http") && !s.startsWith("data:")) {
        img.setAttribute("src", "/project/" + s);
      }
    }

    layer.appendChild(frag);
    layersHost.appendChild(layer);

    for (const s of scripts) {
      try {
        const run = document.createElement("script");
        run.textContent = "(() => { try {\n" + s.textContent + "\n} catch (e) { console.warn('Comp script error (" + comp.id + "):', e); } })();";
        document.body.appendChild(run);
      } catch (e) {
        console.warn("Mount script failed:", comp.id, e);
      }
    }

    mountedLayers.push({ comp, layer });
  }

  if (window.__HF_GET_OVERRIDES__ && window.__HF_GET_OVERRIDES__()) {
    window.__HF_APPLY_OVERRIDES__(window.__HF_GET_OVERRIDES__());
  }

  seek(INITIAL_TIME || 0);
  if (RENDER_MODE) {
    try {
      await document.fonts?.ready;
      const imgs = [...document.querySelectorAll("img")].filter((i) => !i.complete);
      await Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; })));
    } catch (_) {}
    requestAnimationFrame(() => {
      if (window.__HF_GET_OVERRIDES__ && window.__HF_GET_OVERRIDES__()) {
        window.__HF_APPLY_OVERRIDES__(window.__HF_GET_OVERRIDES__());
      }
      seek(INITIAL_TIME || 0);
      document.documentElement.dataset.studioReady = "1";
    });
    return;
  }
  parent.postMessage({
    type: "player:ready",
    duration: DURATION,
    compositions: COMPOSITIONS,
    captionsList: extractCaptionsList(),
  }, "*");
}

// Detectar si getBoundingClientRect() de este navegador ya escala coordenadas por CSS zoom
const ZOOM_RECT_SCALED = (() => {
  try {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:100px;top:0;width:10px;height:10px;zoom:2;visibility:hidden;pointer-events:none;";
    document.body.appendChild(probe);
    const l = probe.getBoundingClientRect().left;
    probe.remove();
    return Math.abs(l - 200) < 20;
  } catch (_) {
    return true;
  }
})();

function getEffectiveZoom(el) {
  let z = 1;
  for (let cur = el; cur && cur.nodeType === 1 && cur !== document.documentElement; cur = cur.parentElement) {
    const cz = parseFloat(getComputedStyle(cur).zoom);
    if (isFinite(cz) && cz > 0) z *= cz;
  }
  return z;
}

function normalizeRect(el, r) {
  if (ZOOM_RECT_SCALED) return r;
  const z = getEffectiveZoom(el);
  if (Math.abs(z - 1) < 0.001) return r;
  return {
    left: r.left * z,
    top: r.top * z,
    right: r.right * z,
    bottom: r.bottom * z,
    width: r.width * z,
    height: r.height * z,
  };
}

function getPaintedImgRect(img) {
  const r = normalizeRect(img, img.getBoundingClientRect());
  if (r.width <= 0 || r.height <= 0) return r;
  const cs = getComputedStyle(img);
  if (cs.objectFit === "contain" && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const natRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = r.width / r.height;
    let pw = r.width;
    let ph = r.height;
    if (natRatio > boxRatio) ph = r.width / natRatio;
    else pw = r.height * natRatio;
    const pl = r.left + (r.width - pw) / 2;
    const pt = r.top + (r.height - ph) / 2;
    return { left: pl, top: pt, right: pl + pw, bottom: pt + ph, width: pw, height: ph };
  }
  return r;
}

function getVisualRect(el) {
  if (!el || !document.contains(el)) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  if (el.tagName === "IMG") return getPaintedImgRect(el);
  // Si es un contenedor de imagen sin texto directo (p. ej. #s10-sam, #s09-bank, #s08-upi-logo),
  // medir la union exacta de sus <img> visibles (incluyendo object-fit:contain y scale interno de GSAP)
  const hasDirectText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  if (!hasDirectText) {
    const directImgs = [...el.querySelectorAll(":scope > img")].filter((img) => {
      const cs = getComputedStyle(img);
      return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) >= 0.05;
    });
    const nonImgChildren = [...el.children].filter((c) => c.tagName !== "IMG" && getComputedStyle(c).display !== "none");
    if (directImgs.length > 0 && nonImgChildren.length === 0) {
      let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
      for (const img of directImgs) {
        const ir = getPaintedImgRect(img);
        if (ir.width < 1 || ir.height < 1) continue;
        minL = Math.min(minL, ir.left);
        minT = Math.min(minT, ir.top);
        maxR = Math.max(maxR, ir.right);
        maxB = Math.max(maxB, ir.bottom);
      }
      if (isFinite(minL)) {
        return { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };
      }
    }
  }
  return normalizeRect(el, el.getBoundingClientRect());
}

function showHoverOn(el) {
  if (!el || !document.contains(el)) {
    hoverBox.style.display = "none";
    return;
  }
  const r = getVisualRect(el);
  if (r.width < 2 || r.height < 2) {
    hoverBox.style.display = "none";
    return;
  }
  hoverBox.style.display = "block";
  hoverBox.style.left = r.left - 4 + "px";
  hoverBox.style.top = r.top - 4 + "px";
  hoverBox.style.width = r.width + 8 + "px";
  hoverBox.style.height = r.height + 8 + "px";
  hoverTag.textContent = getStableSelector(el) || el.tagName.toLowerCase();
}

function getEffectiveZ(el, compId) {
  const ownZ = parseInt(getComputedStyle(el).zIndex, 10);
  if (!Number.isNaN(ownZ)) return ownZ;
  for (let e = el.parentElement; e && !e.classList.contains("hf-layer"); e = e.parentElement) {
    const ez = parseInt(getComputedStyle(e).zIndex, 10);
    if (!Number.isNaN(ez)) return ez;
  }
  return el.closest(".hf-layer")?.dataset.captions ? 50 : 10;
}

function extractLayersList() {
  const items = [];
  const seen = new Set();
  let domOrder = 0;

  const activeLayers = editableLayers();

  for (const layer of activeLayers) {
    const compId = layer.dataset.compId;

    if (layer.dataset.captions) {
      // Mostrar solo las filas y palabras del bloque de subtitulo activo en este segundo
      for (const grp of layer.querySelectorAll(".cap-group")) {
        if (parseFloat(getComputedStyle(grp).opacity) < 0.1) continue;
        for (const row of grp.querySelectorAll(".cap-row")) {
          const sel = getStableSelector(row);
          if (!sel || seen.has(sel)) continue;
          seen.add(sel);
          const words = [...row.querySelectorAll(".cap-w")];
          const vis = words.some((w) => parseFloat(getComputedStyle(w).opacity) >= 0.1);
          const txt = row.textContent.replace(/\s+/g, " ").trim();
          const rowZ = getEffectiveZ(row, compId);
          items.push({
            selector: sel,
            label: txt || "Fila subtítulo",
            kind: "caption-row",
            compId,
            visibleNow: vis,
            zIndex: rowZ,
            position: getComputedStyle(row).position,
            domOrder: domOrder++,
          });
          for (const w of words) {
            const wsel = getStableSelector(w);
            if (!wsel || seen.has(wsel)) continue;
            seen.add(wsel);
            const wOwnZ = parseInt(getComputedStyle(w).zIndex, 10);
            items.push({
              selector: wsel,
              label: w.textContent.trim(),
              kind: "caption-word",
              compId,
              visibleNow: parseFloat(getComputedStyle(w).opacity) >= 0.1,
              zIndex: Number.isNaN(wOwnZ) ? rowZ : wOwnZ,
              position: getComputedStyle(w).position,
              domOrder: domOrder++,
              indent: true,
            });
          }
        }
      }
      continue;
    }

    // Escena activa: listar todos los bloques editables significativos
    const nodes = layer.querySelectorAll("*");
    for (const el of nodes) {
      if (isWrapper(el) || !isEditableBlock(el)) continue;
      if (el.parentElement?.closest(GROUP_SELECTOR)) continue;
      // Si es un <img> dentro de un contenedor de imagen con id propio (p. ej. #s05-vsf-ph > #s05-vsf-img),
      // listar el contenedor padre (mismo target que al hacer clic en el canvas) sin duplicar el <img>
      if (el.tagName === "IMG") {
        const imgWrap = el.parentElement?.closest("[id]");
        if (
          imgWrap &&
          imgWrap !== el &&
          !imgWrap.classList.contains("comp-root") &&
          !imgWrap.classList.contains("hf-layer") &&
          elementKind(imgWrap) === "image"
        ) {
          continue;
        }
      }
      const sel = getStableSelector(el);
      if (!sel || seen.has(sel)) continue;
      seen.add(sel);

      let kind = elementKind(el);
      const r = getVisualRect(el);
      if (kind !== "image" && r.width >= STAGE_W - 10 && r.height >= STAGE_H - 40) continue;

      const vis = isElementVisible(el) && r.width >= 4 && r.height >= 4;
      const txt = el.textContent.replace(/\s+/g, " ").trim();

      let label = txt ? txt.slice(0, 34) : sel;
      if (el.matches(GROUP_SELECTOR)) {
        kind = "ribbon";
        label = el.getAttribute("data-studio-group") || el.id || "Grupo";
      } else if (kind === "image") {
        const img = el.matches("img") ? el : el.querySelector("img");
        const srcName = (img?.getAttribute("data-asset") || img?.getAttribute("src") || "").split("/").pop();
        label = srcName ? (el.id || "imagen") + " (" + srcName + ")" : (el.id || "Imagen");
      }

      items.push({
        selector: sel,
        label,
        kind,
        compId,
        visibleNow: vis,
        zIndex: getEffectiveZ(el, compId),
        position: getComputedStyle(el).position,
        domOrder: domOrder++,
      });
    }
  }

  // Orden de capas estilo Figma: mayor z-index / mas arriba en pintado primero
  items.sort((a, b) => b.zIndex - a.zIndex || b.domOrder - a.domOrder);
  return items;
}

let layersTimer = null;
function scheduleLayersSync(immediate = false) {
  clearTimeout(layersTimer);
  if (immediate) {
    parent.postMessage({ type: "player:layers", layers: extractLayersList() }, "*");
    return;
  }
  layersTimer = setTimeout(() => {
    parent.postMessage({ type: "player:layers", layers: extractLayersList() }, "*");
  }, 90);
}

function extractCaptionsList() {
  const groups = [...document.querySelectorAll(".cap-group")];
  return groups.map((g, idx) => {
    const text = g.textContent.replace(/\s+/g, " ").trim();
    const rows = [...g.querySelectorAll(".cap-row")].map((r) => r.textContent.replace(/\s+/g, " ").trim());
    let startTime = 0;
    const capTl = window.__timelines["captions"];
    if (capTl) {
      const children = capTl.getChildren(true, true, false);
      for (const ch of children) {
        if (ch.targets && ch.targets().includes(g) && ch.vars && ch.vars.opacity === 1) {
          startTime = ch.startTime();
          break;
        }
      }
    }
    return { id: g.id, index: idx + 1, text, rows, startTime: +startTime.toFixed(2) };
  });
}

function seek(t) {
  currentTime = Math.max(0, Math.min(DURATION, Number(t) || 0));
  let activeSceneId = null;

  for (const { comp, layer } of mountedLayers) {
    const inRange = currentTime >= comp.start - 0.001 && currentTime < comp.start + comp.duration + 0.001;
    layer.classList.toggle("active", inRange);
    if (inRange) {
      const tl = window.__timelines[comp.id];
      if (tl) {
        const localT = Math.max(0, Math.min(comp.duration, currentTime - comp.start));
        // En GSAP v3, seek(0) desde 0 no dispara tl.set(..., 0): usar epsilon 0.001s en t=0
        tl.seek(localT <= 0 ? 0.001 : localT, false);
      }
      if (!isBackgroundComp(comp) && !isCaptionsComp(comp)) {
        activeSceneId = comp.id;
      }
    }
  }

  updateSelectionBox();
  scheduleLayersSync(!isPlaying);
  parent.postMessage({
    type: "player:time",
    time: currentTime,
    activeSceneId,
  }, "*");
}

function setPlaying(next, startTime) {
  if (next && typeof startTime === "number" && Number.isFinite(startTime)) {
    const clamped = Math.max(0, Math.min(DURATION, startTime));
    if (Math.abs(clamped - currentTime) > 0.02) {
      seek(clamped);
    }
  }
  if (next === isPlaying) return;
  isPlaying = next;
  if (isPlaying) {
    if (currentTime >= DURATION - 0.05) {
      currentTime = 0;
      seek(0);
    }
    playStartWall = performance.now();
    playStartTime = currentTime;
    lastAudioResyncWall = playStartWall;
    if (audioTracks.length) {
      syncAudioTime(currentTime);
      if (audioEl) {
        const p = audioEl.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            if (!isPlaying || !audioEl) return;
            const expected = Math.min(DURATION, playStartTime + (performance.now() - playStartWall) / 1000);
            if (Math.abs(audioEl.currentTime - expected) > 0.25) {
              try { audioEl.currentTime = expected; } catch (_) {}
            }
          }).catch(() => {});
        }
      }
      syncSecondaryTracksPlayback(currentTime);
    }
    const tick = () => {
      if (!isPlaying) return;
      const now = performance.now();
      const wallElapsed = playStartTime + (now - playStartWall) / 1000;
      let elapsed = wallElapsed;
      if (audioEl && !audioEl.paused && !audioEl.seeking && audioEl.readyState >= 2) {
        const diff = Math.abs(audioEl.currentTime - wallElapsed);
        if (diff < 0.35) {
          elapsed = audioEl.currentTime;
        } else if (now - lastAudioResyncWall > 450) {
          lastAudioResyncWall = now;
          try { audioEl.currentTime = Math.min(audioEl.duration || DURATION, wallElapsed); } catch (_) {}
        }
      }
      syncSecondaryTracksPlayback(elapsed);
      if (elapsed >= DURATION) {
        seek(DURATION);
        setPlaying(false);
        parent.postMessage({ type: "player:ended" }, "*");
        return;
      }
      seek(elapsed);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  } else {
    if (rafId) cancelAnimationFrame(rafId);
    for (const tr of audioTracks) {
      if (tr.el && !tr.el.paused) tr.el.pause();
    }
  }
  parent.postMessage({ type: "player:playstate", playing: isPlaying }, "*");
}

function getStableSelector(el) {
  if (!el || el === document.body) return null;
  if (el.id && !el.id.startsWith("comp-root-") && !el.id.startsWith("layer-")) {
    return "#" + CSS.escape(el.id);
  }
  // Positional paths are anchored to the scene root, which carries data-composition-id both here
  // and in hyperframes render, so overrides.json applies identically in the editor and the video.
  const parts = [];
  let cur = el;
  while (cur && cur !== document.body) {
    if (cur.id && !cur.id.startsWith("comp-root-") && !cur.id.startsWith("layer-")) {
      parts.unshift("#" + CSS.escape(cur.id));
      break;
    }
    if (cur.classList.contains("comp-root")) {
      const compId = cur.closest(".hf-layer")?.dataset.compId || "";
      const anchor = `[data-composition-id="${CSS.escape(compId)}"]`;
      parts.unshift(cur.hasAttribute("data-composition-id") ? anchor : `${anchor} :is(#root, #comp-root-${CSS.escape(compId)})`);
      break;
    }
    const parent = cur.parentElement;
    if (!parent) break;
    const siblings = [...parent.children].filter((c) => c.tagName === cur.tagName);
    const tag = cur.tagName.toLowerCase();
    if (siblings.length === 1) {
      parts.unshift(tag);
    } else {
      const idx = [...parent.children].indexOf(cur) + 1;
      parts.unshift(tag + ":nth-child(" + idx + ")");
    }
    cur = parent;
  }
  return parts.join(" > ");
}

function isElementVisible(el) {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.08) {
      return false;
    }
  }
  return true;
}

function pickEditableAt(clientX, clientY) {
  // Busqueda geometrica universal sobre TODOS los elementos visibles de capas activas
  const candidates = [];
  const seenTargets = new Set();
  const activeLayers = editableLayers();

  for (const layer of activeLayers) {
    const isCaption = Boolean(layer.dataset.captions);
    const nodes = layer.querySelectorAll("*");
    for (const el of nodes) {
      const tag = el.tagName;
      if (tag === "STYLE" || tag === "SCRIPT" || tag === "DEFS" || tag === "PATH" || tag === "RECT" || tag === "CIRCLE" || tag === "LINE" || tag === "POLYLINE" || tag === "G") {
        continue;
      }
      if (isWrapper(el)) continue;
      if (!isElementVisible(el)) continue;

      const r = getVisualRect(el);
      if (r.width < 4 || r.height < 4) continue;
      const isMediaEl = tag === "IMG" || tag === "VIDEO" || elementKind(el) === "image";
      if (!isMediaEl && r.width >= STAGE_W - 10 && r.height >= STAGE_H - 40) continue;
      if (clientX < r.left - 6 || clientX > r.right + 6 || clientY < r.top - 6 || clientY > r.bottom + 6) {
        continue;
      }

      let target = el;
      // Anything inside a [data-studio-group] (e.g. a repeating ticker) selects the whole group
      const group = el.closest(GROUP_SELECTOR);
      if (group) {
        target = group;
      } else if (tag === "IMG") {
        const wrap = el.parentElement?.closest("[id]");
        if (wrap && !wrap.classList.contains("comp-root") && !wrap.classList.contains("hf-layer")) {
          target = wrap;
        }
      } else if (tag === "SVG") {
        const wrap = el.parentElement?.closest("[id]");
        if (wrap && !wrap.classList.contains("comp-root") && !wrap.classList.contains("hf-layer")) {
          target = wrap;
        }
      }

      if (seenTargets.has(target)) continue;
      seenTargets.add(target);

      const tr = getVisualRect(target);
      const isMediaTarget = target.tagName === "IMG" || target.tagName === "VIDEO" || elementKind(target) === "image";
      if (!isMediaTarget && tr.width >= STAGE_W - 10 && tr.height >= STAGE_H - 40) continue;

      const hasDirectText = [...target.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const cs = getComputedStyle(target);
      const hasVisualBox =
        (cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") ||
        (cs.borderTopWidth && parseFloat(cs.borderTopWidth) > 0);

      let prio = 0;
      if (target.classList.contains("cap-w")) prio = 100;
      else if (target.matches(GROUP_SELECTOR)) prio = 88;
      else if (hasDirectText && target.children.length === 0) prio = 92;
      else if (hasDirectText) prio = 82;
      else if (target.classList.contains("cap-row")) prio = 70;
      else if (elementKind(target) === "image") prio = 58;
      else if (hasVisualBox) prio = 46;
      else continue;

      if (isCaption) prio += 15;
      const area = Math.max(1, tr.width * tr.height);
      candidates.push({ target, prio, area });
    }
  }

  if (candidates.length) {
    candidates.sort((a, b) => b.prio - a.prio || a.area - b.area);
    return candidates[0].target;
  }
  return null;
}

function describeElement(el) {
  if (!el) return null;
  const selector = getStableSelector(el);
  const cs = getComputedStyle(el);
  const rect = getVisualRect(el);
  const layer = el.closest(".hf-layer");
  const compId = layer ? layer.dataset.compId : "";
  const hasOnlyText = el.children.length === 0;
  const directText = [...el.childNodes]
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent)
    .join("")
    .trim();

  const kind = elementKind(el);

  const parentEditable =
    el.classList.contains("cap-w")
      ? el.closest(".cap-row")
      : el.classList.contains("cap-row")
      ? el.closest(".cap-lettering")
      : el.parentElement &&
        !el.parentElement.classList.contains("comp-root") &&
        !el.parentElement.classList.contains("hf-layer") &&
        el.parentElement.id !== "studio-stage"
      ? el.parentElement
      : null;

  return {
    selector,
    compId,
    kind,
    tag: el.tagName.toLowerCase(),
    text: hasOnlyText ? el.textContent : directText,
    canEditText: kind !== "image" && Boolean(hasOnlyText ? el.textContent.trim() : directText),
    parentSelector: parentEditable ? getStableSelector(parentEditable) : null,
    rect: {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    computed: {
      position: cs.position,
      top: cs.top,
      left: cs.left,
      width: cs.width,
      height: cs.height,
      marginTop: cs.marginTop,
      marginLeft: cs.marginLeft,
      marginRight: cs.marginRight,
      alignSelf: cs.alignSelf,
      textAlign: cs.textAlign,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      color: cs.color,
      letterSpacing: cs.letterSpacing,
      lineHeight: cs.lineHeight,
      zoom: cs.zoom || "1",
      rotate: cs.rotate || "none",
    },
  };
}

function updateSelectionBox() {
  selectLayer.innerHTML = "";
  const visible = selectedEls.filter((el) => el && document.contains(el) && isElementVisible(el));
  if (!visible.length) {
    selectBox.style.display = "none";
    return;
  }

  if (visible.length === 1) {
    const el = visible[0];
    const r = getVisualRect(el);
    if (!r.width && !r.height) {
      selectBox.style.display = "none";
      return;
    }
    selectBox.style.display = "block";
    selectBox.style.left = r.left - 4 + "px";
    selectBox.style.top = r.top - 4 + "px";
    selectBox.style.width = r.width + 8 + "px";
    selectBox.style.height = r.height + 8 + "px";
    selectTag.textContent = getStableSelector(el) + " · " + Math.round(r.left) + ", " + Math.round(r.top);
    return;
  }

  // Multiseleccion: caja por cada elemento + caja grupal alrededor
  let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
  for (const el of visible) {
    const r = getVisualRect(el);
    if (!r.width && !r.height) continue;
    minL = Math.min(minL, r.left);
    minT = Math.min(minT, r.top);
    maxR = Math.max(maxR, r.right);
    maxB = Math.max(maxB, r.bottom);
    const box = document.createElement("div");
    box.className = "hf-sel-item-box";
    box.style.left = r.left - 3 + "px";
    box.style.top = r.top - 3 + "px";
    box.style.width = r.width + 6 + "px";
    box.style.height = r.height + 6 + "px";
    selectLayer.appendChild(box);
  }
  if (!isFinite(minL)) {
    selectBox.style.display = "none";
    return;
  }
  selectBox.style.display = "block";
  selectBox.style.left = minL - 8 + "px";
  selectBox.style.top = minT - 8 + "px";
  selectBox.style.width = (maxR - minL) + 16 + "px";
  selectBox.style.height = (maxB - minT) + 16 + "px";
  selectTag.textContent = visible.length + " elementos · " + Math.round(minL) + ", " + Math.round(minT);
}

function notifySelection() {
  selectedEls = selectedEls.filter((el) => el && document.contains(el));
  selectedEl = selectedEls[selectedEls.length - 1] || null;
  selectedSelector = selectedEl ? getStableSelector(selectedEl) : null;
  updateSelectionBox();
  parent.postMessage({
    type: "player:selected",
    info: describeElement(selectedEl),
    items: selectedEls.map((el) => describeElement(el)).filter(Boolean),
  }, "*");
}

function selectElement(el, additive = false) {
  if (!el) {
    selectedEls = [];
    notifySelection();
    return;
  }
  if (additive) {
    const idx = selectedEls.indexOf(el);
    if (idx >= 0) {
      if (selectedEls.length > 1) selectedEls.splice(idx, 1);
    } else {
      selectedEls.push(el);
    }
  } else {
    selectedEls = [el];
  }
  notifySelection();
}

// Smart Guides (estilo Figma): recolectar anchors del canvas + elementos visibles
const SNAP_THRESHOLD = 9;

function collectSnapTargets(excludeEls) {
  const excluded = Array.isArray(excludeEls) ? excludeEls : [excludeEls];
  const isReels = STAGE_W === 1080 && STAGE_H === 1920;
  const safeL = isReels ? 78 : Math.round(STAGE_W * 0.06);
  const safeR = isReels ? 980 : Math.round(STAGE_W * 0.94);
  const safeT = isReels ? 250 : Math.round(STAGE_H * 0.06);
  const safeB = isReels ? 1570 : Math.round(STAGE_H * 0.94);
  const targets = [
    { left: 0, cx: STAGE_W / 2, right: STAGE_W, top: 0, cy: STAGE_H / 2, bottom: STAGE_H, isCanvas: true, label: "Centro canvas" },
    { left: safeL, cx: (safeL + safeR) / 2, right: safeR, top: safeT, cy: (safeT + safeB) / 2, bottom: safeB, isCanvas: true, isSafe: true, label: "Zona segura" },
  ];

  const activeLayers = editableLayers();
  const seen = new Set();

  for (const layer of activeLayers) {
    const nodes = [...layer.querySelectorAll("*")].filter((el) => el.classList.contains("cap-row") || isEditableBlock(el));
    for (const el of nodes) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (
        excluded.some((ex) => ex && (el === ex || ex.contains(el) || el.contains(ex))) ||
        isWrapper(el)
      ) continue;
      if (!isElementVisible(el)) continue;
      if (el.classList.contains("cap-row")) {
        const hasVisWord = [...el.querySelectorAll(".cap-w")].some((w) => parseFloat(getComputedStyle(w).opacity) >= 0.5);
        if (!hasVisWord) continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.width > STAGE_W - 10) continue;
      targets.push({
        left: r.left,
        cx: r.left + r.width / 2,
        right: r.right,
        top: r.top,
        cy: r.top + r.height / 2,
        bottom: r.bottom,
        isCanvas: false,
      });
    }
  }
  return targets;
}

function clearSmartGuides() {
  smartGuidesSvg.innerHTML = "";
}

function renderSmartGuides(guides) {
  if (!guides.length) {
    smartGuidesSvg.innerHTML = "";
    return;
  }
  const parts = [];
  for (const g of guides) {
    const color = g.isCanvas ? "#01b7af" : "#ff2e97";
    const dash = g.isSafe ? ' stroke-dasharray="8 6"' : "";
    if (g.orient === "v") {
      parts.push('<line x1="' + g.pos + '" y1="' + g.from + '" x2="' + g.pos + '" y2="' + g.to + '" stroke="' + color + '" stroke-width="2.5"' + dash + ' />');
      if (g.badge) {
        const bx = Math.min(STAGE_W - 150, Math.max(12, g.pos + 8));
        const by = Math.min(STAGE_H - 80, Math.max(60, (g.from + g.to) / 2));
        const bw = g.badge.length * 12 + 18;
        parts.push('<rect x="' + bx + '" y="' + (by - 20) + '" width="' + bw + '" height="28" rx="6" fill="' + color + '" />');
        parts.push('<text x="' + (bx + 9) + '" y="' + by + '" fill="#061313" font-family="Inter, sans-serif" font-size="18" font-weight="800">' + g.badge + '</text>');
      }
    } else {
      parts.push('<line x1="' + g.from + '" y1="' + g.pos + '" x2="' + g.to + '" y2="' + g.pos + '" stroke="' + color + '" stroke-width="2.5"' + dash + ' />');
      if (g.badge) {
        const bx = Math.min(STAGE_W - 180, Math.max(24, (g.from + g.to) / 2));
        const by = Math.min(STAGE_H - 60, Math.max(40, g.pos - 10));
        const bw = g.badge.length * 12 + 18;
        parts.push('<rect x="' + bx + '" y="' + (by - 20) + '" width="' + bw + '" height="28" rx="6" fill="' + color + '" />');
        parts.push('<text x="' + (bx + 9) + '" y="' + by + '" fill="#061313" font-family="Inter, sans-serif" font-size="18" font-weight="800">' + g.badge + '</text>');
      }
    }
  }
  smartGuidesSvg.innerHTML = parts.join("");
}

function computeSnap(startRect, dx, dy, targets) {
  const prop = {
    left: startRect.left + dx,
    cx: startRect.left + startRect.width / 2 + dx,
    right: startRect.right + dx,
    top: startRect.top + dy,
    cy: startRect.top + startRect.height / 2 + dy,
    bottom: startRect.bottom + dy,
  };

  let bestX = null;
  let bestY = null;

  for (const t of targets) {
    const xChecks = t.isCanvas
      ? (t.isSafe
          ? [
              { p: prop.left, a: t.left, badge: "Margen izq" },
              { p: prop.right, a: t.right, badge: "Margen der" },
            ]
          : [{ p: prop.cx, a: t.cx, badge: "Centro X" }])
      : [
          { p: prop.left, a: t.left, badge: "Izq" },
          { p: prop.cx, a: t.cx, badge: "Centro" },
          { p: prop.right, a: t.right, badge: "Der" },
          { p: prop.left, a: t.right, badge: "" },
          { p: prop.right, a: t.left, badge: "" },
        ];

    for (const c of xChecks) {
      const dist = Math.abs(c.a - c.p);
      if (dist <= SNAP_THRESHOLD && (!bestX || dist < bestX.dist)) {
        bestX = {
          dist,
          delta: c.a - c.p,
          pos: Math.round(c.a),
          from: t.isCanvas ? 0 : Math.max(0, Math.min(prop.top, t.top) - 24),
          to: t.isCanvas ? STAGE_H : Math.min(STAGE_H, Math.max(prop.bottom, t.bottom) + 24),
          isCanvas: Boolean(t.isCanvas),
          isSafe: Boolean(t.isSafe),
          badge: c.badge,
        };
      }
    }

    const yChecks = t.isCanvas
      ? (t.isSafe
          ? [
              { p: prop.top, a: t.top, badge: "Tope IG" },
              { p: prop.bottom, a: t.bottom, badge: "Base IG" },
            ]
          : [{ p: prop.cy, a: t.cy, badge: "Centro Y" }])
      : [
          { p: prop.top, a: t.top, badge: "Arriba" },
          { p: prop.cy, a: t.cy, badge: "Centro" },
          { p: prop.bottom, a: t.bottom, badge: "Abajo" },
          { p: prop.top, a: t.bottom, badge: "" },
          { p: prop.bottom, a: t.top, badge: "" },
        ];

    for (const c of yChecks) {
      const dist = Math.abs(c.a - c.p);
      if (dist <= SNAP_THRESHOLD && (!bestY || dist < bestY.dist)) {
        bestY = {
          dist,
          delta: c.a - c.p,
          pos: Math.round(c.a),
          from: t.isCanvas ? 0 : Math.max(0, Math.min(prop.left, t.left) - 24),
          to: t.isCanvas ? STAGE_W : Math.min(STAGE_W, Math.max(prop.right, t.right) + 24),
          isCanvas: Boolean(t.isCanvas),
          isSafe: Boolean(t.isSafe),
          badge: c.badge,
        };
      }
    }
  }

  const guides = [];
  let snapDx = dx;
  let snapDy = dy;
  if (bestX) {
    snapDx += bestX.delta;
    guides.push({ orient: "v", ...bestX });
  }
  if (bestY) {
    snapDy += bestY.delta;
    guides.push({ orient: "h", ...bestY });
  }
  return { dx: snapDx, dy: snapDy, guides };
}

// Bloquear drag nativo de imagenes del navegador (evita que corte el arrastre de logos/renders)
document.addEventListener("dragstart", (e) => e.preventDefault());

function isWordDetached(el) {
  if (!el || !el.classList.contains("cap-w")) return false;
  const ov = window.__HF_GET_OVERRIDES__ && window.__HF_GET_OVERRIDES__();
  const sel = getStableSelector(el);
  const entry = ov?.elements?.[sel];
  if (!entry) return false;
  if (entry.detached === false) return false;
  if (entry.detached) return true;
  // Si el usuario ya edito estilo propio o movio esta palabra individualmente, desvincular automaticamente.
  // Reordenar capas (zIndex + position:relative sin left/top) NO desvincula la palabra de su fila.
  const st = entry.style || {};
  const hasOwnOffset =
    (st.left && st.left !== "0px" && st.left !== "auto") ||
    (st.top && st.top !== "0px" && st.top !== "auto");
  return Boolean(
    st.fontSize || st.fontWeight || st.fontStyle || st.color || st.fontFamily || st.zoom || st.rotate || hasOwnOffset
  );
}

function measureDragItem(el) {
  const moveTarget =
    el.classList.contains("cap-w") && !isWordDetached(el)
      ? el.closest(".cap-row") || el
      : el;
  const moveSel = getStableSelector(moveTarget);
  const cs = getComputedStyle(moveTarget);
  const isAbs = cs.position === "absolute" || cs.position === "fixed";
  const rect = getVisualRect(moveTarget);
  const zoom = getEffectiveZoom(moveTarget);

  let origLeft = 0;
  let origTop = 0;
  let stretchWidth = null;
  let stretchHeight = null;
  if (isAbs) {
    // Usar offsetLeft/offsetTop reales para elementos centrados con left:0; right:0; margin:0 auto
    origLeft = isFinite(moveTarget.offsetLeft) ? moveTarget.offsetLeft : (parseFloat(cs.left) || rect.left / zoom || 0);
    origTop = isFinite(moveTarget.offsetTop) ? moveTarget.offsetTop : (parseFloat(cs.top) || rect.top / zoom || 0);
    // Si estaba estirado con left + right o top + bottom (p. ej. .plate, .ui-win, .doc-photo con inset:0), preservar sus dimensiones
    const hasAutoCenterMargins = parseFloat(cs.marginLeft) > 0 && parseFloat(cs.marginRight) > 0;
    if (cs.right !== "auto" && cs.left !== "auto" && !hasAutoCenterMargins && moveTarget.offsetWidth > 0) {
      stretchWidth = Math.round(moveTarget.offsetWidth);
    }
    const hasAutoVertMargins = parseFloat(cs.marginTop) > 0 && parseFloat(cs.marginBottom) > 0;
    if (cs.bottom !== "auto" && cs.top !== "auto" && !hasAutoVertMargins && moveTarget.offsetHeight > 0) {
      stretchHeight = Math.round(moveTarget.offsetHeight);
    }
  } else {
    // En flujo (flex/block o palabra .cap-w desvinculada): position:relative desplaza sin empujar a los hermanos
    origLeft = cs.position === "relative" ? (parseFloat(cs.left) || 0) : 0;
    origTop = cs.position === "relative" ? (parseFloat(cs.top) || 0) : 0;
  }

  return {
    el: moveTarget,
    selector: moveSel,
    mode: isAbs ? "abs" : "rel",
    origLeft,
    origTop,
    stretchWidth,
    stretchHeight,
    zoom,
    rect,
  };
}

// Tirador visual de rotacion directa sobre el canvas (#hf-rotate-handle)
let rotateState = null;

rotateHandle.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || !selectedEls.length) return;
  e.stopPropagation();
  e.preventDefault();

  const items = [];
  const seen = new Set();
  let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
  for (const el of selectedEls) {
    const sel = getStableSelector(el);
    if (!sel || seen.has(sel)) continue;
    seen.add(sel);
    const r = getVisualRect(el);
    minL = Math.min(minL, r.left);
    minT = Math.min(minT, r.top);
    maxR = Math.max(maxR, r.right);
    maxB = Math.max(maxB, r.bottom);
    const rawRot = getComputedStyle(el).rotate;
    const origDeg = rawRot && rawRot !== "none" ? (parseFloat(rawRot) || 0) : 0;
    items.push({ el, selector: sel, origDeg });
  }
  if (!items.length) return;

  const cx = (minL + maxR) / 2;
  const cy = (minT + maxB) / 2;
  const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);

  rotateState = {
    pointerId: e.pointerId,
    items,
    cx,
    cy,
    startAngle,
    started: false,
  };
  rotateHandle.setPointerCapture?.(e.pointerId);
});

rotateHandle.addEventListener("pointermove", (e) => {
  if (!rotateState || rotateState.pointerId !== e.pointerId) return;
  e.stopPropagation();
  if (!rotateState.started) {
    rotateState.started = true;
    parent.postMessage({ type: "player:drag-start", selectors: rotateState.items.map((it) => it.selector) }, "*");
  }
  const curAngle = Math.atan2(e.clientY - rotateState.cy, e.clientX - rotateState.cx) * (180 / Math.PI);
  let delta = curAngle - rotateState.startAngle;

  const patches = [];
  let displayDeg = 0;
  for (const it of rotateState.items) {
    let deg = it.origDeg + delta;
    // Normalizar a [-180, 180]
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    if (e.shiftKey) {
      deg = Math.round(deg / 15) * 15;
    } else if (Math.abs(deg) <= 3) {
      deg = 0;
    } else {
      deg = Math.round(deg);
    }
    displayDeg = deg;
    patches.push({ selector: it.selector, style: { rotate: deg === 0 ? "" : deg + "deg" } });
  }

  parent.postMessage({ type: "player:drag-patch-batch", patches, final: false }, "*");
  updateSelectionBox();
  selectTag.textContent = (rotateState.items.length > 1 ? rotateState.items.length + " elementos" : rotateState.items[0].selector) + " · " + displayDeg + "°";
});

function finishRotate(e) {
  if (!rotateState || rotateState.pointerId !== e.pointerId) return;
  e.stopPropagation();
  if (rotateState.started) {
    parent.postMessage({
      type: "player:drag-end",
      info: describeElement(selectedEl),
      items: selectedEls.map((el) => describeElement(el)).filter(Boolean),
    }, "*");
  }
  rotateState = null;
  rotateHandle.releasePointerCapture?.(e.pointerId);
}

rotateHandle.addEventListener("pointerup", finishRotate);
rotateHandle.addEventListener("pointercancel", finishRotate);
rotateHandle.addEventListener("lostpointercapture", () => { rotateState = null; });

// Drag & Drop con Pointer Events + Smart Guides + Marquee + Multiseleccion (Modern Web Guidance)
let dragState = null;
let marqueeState = null;
let externalMarqueeBase = [];

function collectEditableInRect(rect) {
  if (!rect) return [];
  const rl = Math.min(rect.left, rect.right);
  const rr = Math.max(rect.left, rect.right);
  const rt = Math.min(rect.top, rect.bottom);
  const rb = Math.max(rect.top, rect.bottom);
  if (rr - rl < 2 || rb - rt < 2) return [];

  const matched = [];
  const seenTargets = new Set();
  const activeLayers = editableLayers();

  for (const layer of activeLayers) {
    const nodes = layer.querySelectorAll("*");
    for (const el of nodes) {
      const tag = el.tagName;
      if (tag === "STYLE" || tag === "SCRIPT" || tag === "DEFS" || tag === "PATH" || tag === "RECT" || tag === "CIRCLE" || tag === "LINE" || tag === "POLYLINE" || tag === "G") {
        continue;
      }
      if (isWrapper(el)) continue;
      if (!isElementVisible(el)) continue;

      // En recuadro marquee, no separar spans inline sin id (p. ej. <span class="it"> dentro de .head)
      if (
        !el.id &&
        !el.classList.contains("cap-w") &&
        (tag === "SPAN" || tag === "STRONG" || tag === "EM" || tag === "B" || tag === "I") &&
        el.parentElement &&
        [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      ) {
        continue;
      }

      let target = el;
      const group = el.closest(GROUP_SELECTOR);
      if (group) {
        target = group;
      } else if (tag === "IMG" || tag === "SVG") {
        const wrap = el.parentElement?.closest("[id]");
        if (wrap && !wrap.classList.contains("comp-root") && !wrap.classList.contains("hf-layer")) {
          target = wrap;
        }
      }

      if (seenTargets.has(target)) continue;
      seenTargets.add(target);

      const tr = getVisualRect(target);
      if (tr.width < 4 || tr.height < 4) continue;
      if (tr.width >= STAGE_W - 10 && tr.height >= STAGE_H - 40) continue;

      const hasDirectText = [...target.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const cs = getComputedStyle(target);
      const hasVisualBox =
        (cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") ||
        (cs.borderTopWidth && parseFloat(cs.borderTopWidth) > 0);

      const selectable =
        target.classList.contains("cap-w") ||
        target.matches(GROUP_SELECTOR) ||
        hasDirectText ||
        elementKind(target) === "image" ||
        hasVisualBox;
      if (!selectable) continue;

      // Intersección geométrica (estilo Figma)
      const intersects = tr.right >= rl && tr.left <= rr && tr.bottom >= rt && tr.top <= rb;
      if (!intersects) continue;

      matched.push(target);
    }
  }

  // Evitar seleccionar padre e hijo a la vez (previene doble desplazamiento al arrastrar)
  return matched.filter((el) => !matched.some((other) => other !== el && el.contains(other)));
}

function applyMarqueeSelection(rect, additive, baseList) {
  const hits = collectEditableInRect(rect);
  if (additive) {
    const merged = [...baseList];
    for (const el of hits) {
      if (!merged.includes(el)) merged.push(el);
    }
    selectedEls = merged;
  } else {
    selectedEls = hits;
  }
  notifySelection();
}

document.addEventListener("pointermove", (e) => {
  if (marqueeState && marqueeState.pointerId === e.pointerId) {
    marqueeState.curX = e.clientX;
    marqueeState.curY = e.clientY;
    const dx = marqueeState.curX - marqueeState.startX;
    const dy = marqueeState.curY - marqueeState.startY;
    if (!marqueeState.moved && Math.hypot(dx, dy) < 5) return;
    marqueeState.moved = true;
    hoverBox.style.display = "none";

    const l = Math.min(marqueeState.startX, marqueeState.curX);
    const t = Math.min(marqueeState.startY, marqueeState.curY);
    const w = Math.abs(dx);
    const h = Math.abs(dy);
    marqueeBox.style.display = "block";
    marqueeBox.style.left = l + "px";
    marqueeBox.style.top = t + "px";
    marqueeBox.style.width = w + "px";
    marqueeBox.style.height = h + "px";

    applyMarqueeSelection(
      { left: l, top: t, right: l + w, bottom: t + h },
      marqueeState.additive,
      marqueeState.baseEls
    );
    return;
  }

  if (dragState && dragState.pointerId === e.pointerId) {
    let dx = e.clientX - dragState.startX;
    let dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) < 4) return;
    if (!dragState.moved) {
      dragState.moved = true;
      parent.postMessage({ type: "player:drag-start", selectors: dragState.items.map((it) => it.selector) }, "*");
    }

    if (snapEnabled && !e.altKey) {
      const snapped = computeSnap(dragState.groupRect, dx, dy, dragState.snapTargets);
      dx = snapped.dx;
      dy = snapped.dy;
      renderSmartGuides(snapped.guides);
    } else {
      clearSmartGuides();
    }

    const patches = [];
    for (const it of dragState.items) {
      const z = it.zoom || 1;
      const patch = {};
      if (it.mode === "abs") {
        patch.left = Math.round(it.origLeft + dx / z) + "px";
        patch.top = Math.round(it.origTop + dy / z) + "px";
        patch.right = "auto";
        patch.marginLeft = "0px";
        patch.marginRight = "0px";
        if (it.stretchWidth) {
          patch.width = it.stretchWidth + "px";
        }
        if (it.stretchHeight) {
          patch.bottom = "auto";
          patch.height = it.stretchHeight + "px";
        }
      } else {
        patch.position = "relative";
        patch.left = Math.round(it.origLeft + dx / z) + "px";
        patch.top = Math.round(it.origTop + dy / z) + "px";
      }
      patches.push({ selector: it.selector, style: patch });
    }

    parent.postMessage({
      type: "player:drag-patch-batch",
      patches,
      final: false,
    }, "*");
    updateSelectionBox();
    return;
  }

  const hovered = pickEditableAt(e.clientX, e.clientY);
  if (hovered && !selectedEls.includes(hovered)) {
    showHoverOn(hovered);
  } else {
    hoverBox.style.display = "none";
  }
});

document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  const picked = pickEditableAt(e.clientX, e.clientY);
  if (!picked) {
    // Clic en espacio vacío dentro del canvas: iniciar recuadro de selección (o deseleccionar si es clic simple)
    marqueeState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      additive: e.shiftKey,
      baseEls: e.shiftKey ? [...selectedEls] : [],
      moved: false,
    };
    document.documentElement.setPointerCapture?.(e.pointerId);
    return;
  }

  if (e.shiftKey) {
    selectElement(picked, true);
  } else if (!selectedEls.includes(picked)) {
    selectElement(picked, false);
  } else {
    // Ya estaba en la seleccion multiple: mantener el grupo listo para mover todo junto
    notifySelection();
  }

  if (!selectedEls.length) return;

  // Deduplicar targets movibles y evitar mover padre + hijo a la vez (p. ej. .cap-row y una palabra .cap-w desvinculada dentro de esa fila)
  const bySel = new Map();
  for (const el of selectedEls) {
    const m = measureDragItem(el);
    if (m.selector && !bySel.has(m.selector)) {
      bySel.set(m.selector, m);
    }
  }
  const rawItems = [...bySel.values()];
  const items = rawItems.filter(
    (it) => !rawItems.some((other) => other !== it && other.el.contains(it.el))
  );
  if (!items.length) return;

  let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
  for (const it of items) {
    minL = Math.min(minL, it.rect.left);
    minT = Math.min(minT, it.rect.top);
    maxR = Math.max(maxR, it.rect.right);
    maxB = Math.max(maxB, it.rect.bottom);
  }

  dragState = {
    pointerId: e.pointerId,
    items,
    startX: e.clientX,
    startY: e.clientY,
    groupRect: {
      left: minL,
      top: minT,
      right: maxR,
      bottom: maxB,
      width: maxR - minL,
      height: maxB - minT,
    },
    snapTargets: collectSnapTargets(items.map((it) => it.el)),
    moved: false,
  };
  document.documentElement.setPointerCapture?.(e.pointerId);
});

function finishDrag(e) {
  if (marqueeState && (!e || marqueeState.pointerId === e.pointerId)) {
    const st = marqueeState;
    marqueeState = null;
    marqueeBox.style.display = "none";
    if (!st.moved && !st.additive) {
      selectElement(null);
    }
    document.documentElement.releasePointerCapture?.(st.pointerId);
    return;
  }
  if (!dragState || (e && dragState.pointerId !== e.pointerId)) return;
  clearSmartGuides();
  if (dragState.moved) {
    parent.postMessage({
      type: "player:drag-end",
      info: describeElement(selectedEl),
      items: selectedEls.map((el) => describeElement(el)).filter(Boolean),
    }, "*");
  }
  dragState = null;
  document.documentElement.releasePointerCapture?.(e?.pointerId);
}

document.addEventListener("pointerup", finishDrag);
document.addEventListener("pointercancel", finishDrag);
document.addEventListener("lostpointercapture", () => {
  clearSmartGuides();
  marqueeBox.style.display = "none";
  marqueeState = null;
  dragState = null;
});

// Reenviar atajos de teclado (Ctrl+Z, Cmd+Z, Ctrl+Shift+Z, Cmd+S, Space, flechas) cuando el foco esta en el canvas
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  const isUndo = mod && (k === "z" || k === "y");
  const isSave = mod && k === "s";
  const isNav = e.key === "Escape" || e.key === "Delete" || e.key === "Backspace" || e.code === "Space" || ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key);
  if (isUndo || isSave || isNav) {
    e.preventDefault();
    parent.postMessage({
      type: "player:key",
      key: e.key,
      code: e.code,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
    }, "*");
  }
});

window.addEventListener("message", (e) => {
  const msg = e.data || {};
  if (msg.type === "studio:seek") {
    if (isPlaying) setPlaying(false);
    seek(msg.time);
    syncAudioTime(currentTime);
  } else if (msg.type === "studio:play") {
    setPlaying(true, msg.time);
  } else if (msg.type === "studio:pause") {
    setPlaying(false);
  } else if (msg.type === "studio:mute") {
    audioMuted = Boolean(msg.muted);
    for (const tr of audioTracks) {
      if (tr.el) tr.el.muted = audioMuted;
    }
  } else if (msg.type === "studio:guides") {
    safeGuides.classList.toggle("on", Boolean(msg.on));
  } else if (msg.type === "studio:snap") {
    snapEnabled = Boolean(msg.on);
  } else if (msg.type === "studio:overrides") {
    if (window.__HF_APPLY_OVERRIDES__) {
      window.__HF_APPLY_OVERRIDES__(msg.data);
      updateSelectionBox();
      requestAnimationFrame(() => updateSelectionBox());
      scheduleLayersSync(true);
      if (selectedEls.length) {
        parent.postMessage({
          type: "player:selected",
          info: describeElement(selectedEl),
          items: selectedEls.map((el) => describeElement(el)).filter(Boolean),
        }, "*");
      }
    }
  } else if (msg.type === "studio:hover-selector") {
    try {
      const el = msg.selector ? document.querySelector(msg.selector) : null;
      showHoverOn(el);
    } catch (_) {
      hoverBox.style.display = "none";
    }
  } else if (msg.type === "studio:select-selector") {
    try {
      const el = msg.selector ? document.querySelector(msg.selector) : null;
      selectElement(el, Boolean(msg.additive));
    } catch (_) {}
  } else if (msg.type === "studio:resize-stage") {
    const nw = Math.max(200, Math.min(4096, Math.round(Number(msg.width) || STAGE_W)));
    const nh = Math.max(200, Math.min(4096, Math.round(Number(msg.height) || STAGE_H)));
    STAGE_W = nw;
    STAGE_H = nh;
    document.documentElement.style.width = nw + "px";
    document.documentElement.style.height = nh + "px";
    document.body.style.width = nw + "px";
    document.body.style.height = nh + "px";
    const stageEl = document.getElementById("studio-stage");
    if (stageEl) {
      stageEl.style.width = nw + "px";
      stageEl.style.height = nh + "px";
    }
    smartGuidesSvg.setAttribute("viewBox", `0 0 ${nw} ${nh}`);
    smartGuidesSvg.setAttribute("width", String(nw));
    smartGuidesSvg.setAttribute("height", String(nh));
    safeGuides.classList.toggle("non-reels", !(nw === 1080 && nh === 1920));
    clearSmartGuides();
    updateSelectionBox();
    requestAnimationFrame(() => updateSelectionBox());
  } else if (msg.type === "studio:marquee-start") {
    externalMarqueeBase = msg.additive ? [...selectedEls] : [];
  } else if (msg.type === "studio:marquee-select") {
    hoverBox.style.display = "none";
    applyMarqueeSelection(msg.rect, Boolean(msg.additive), externalMarqueeBase);
  } else if (msg.type === "studio:align") {
    const axis = msg.axis;
    if (!selectedEls.length || (axis !== "h" && axis !== "v")) return;
    const bySel = new Map();
    for (const el of selectedEls) {
      const m = measureDragItem(el);
      if (m.selector && !bySel.has(m.selector)) bySel.set(m.selector, m);
    }
    const rawItems = [...bySel.values()];
    const items = rawItems.filter(
      (it) => !rawItems.some((other) => other !== it && other.el.contains(it.el))
    );
    if (!items.length) return;

    let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
    for (const it of items) {
      minL = Math.min(minL, it.rect.left);
      minT = Math.min(minT, it.rect.top);
      maxR = Math.max(maxR, it.rect.right);
      maxB = Math.max(maxB, it.rect.bottom);
    }
    const dx = axis === "h" ? STAGE_W / 2 - (minL + maxR) / 2 : 0;
    const dy = axis === "v" ? STAGE_H / 2 - (minT + maxB) / 2 : 0;

    const patches = [];
    for (const it of items) {
      const z = it.zoom || 1;
      const patch = {};
      if (it.mode === "abs") {
        if (axis === "h") {
          patch.left = Math.round(it.origLeft + dx / z) + "px";
          patch.right = "auto";
          patch.marginLeft = "0px";
          patch.marginRight = "0px";
          if (it.stretchWidth) patch.width = it.stretchWidth + "px";
        } else {
          patch.top = Math.round(it.origTop + dy / z) + "px";
          patch.bottom = "auto";
          patch.marginTop = "0px";
          patch.marginBottom = "0px";
          if (it.stretchHeight) patch.height = it.stretchHeight + "px";
        }
      } else {
        patch.position = "relative";
        if (axis === "h") {
          patch.left = Math.round(it.origLeft + dx / z) + "px";
        } else {
          patch.top = Math.round(it.origTop + dy / z) + "px";
        }
      }
      patches.push({ selector: it.selector, style: patch });
    }
    parent.postMessage({ type: "player:drag-start", selectors: items.map((it) => it.selector) }, "*");
    parent.postMessage({ type: "player:drag-patch-batch", patches, final: true }, "*");
  } else if (msg.type === "studio:select-many") {
    try {
      selectedEls = (msg.selectors || [])
        .map((s) => { try { return document.querySelector(s); } catch (_) { return null; } })
        .filter(Boolean);
      notifySelection();
    } catch (_) {}
  }
});

mountAll();
