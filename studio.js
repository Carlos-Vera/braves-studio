// BravesLab HyperFrames Visual Studio Frontend
(() => {
  const iframe = document.getElementById("player-iframe");
  const viewport = document.getElementById("canvas-viewport");
  const frameBox = document.getElementById("canvas-frame");
  const projectSelect = document.getElementById("project-select");
  const canvasSizeSelect = document.getElementById("canvas-size-select");
  const sceneBadge = document.getElementById("scene-badge");
  const saveStatus = document.getElementById("save-status");
  const srLive = document.getElementById("sr-live");

  const btnSnap = document.getElementById("btn-snap");
  const btnGuides = document.getElementById("btn-guides");
  const btnReload = document.getElementById("btn-reload");
  const btnUndo = document.getElementById("btn-undo");
  const btnRedo = document.getElementById("btn-redo");
  const btnResetAll = document.getElementById("btn-reset-all");
  const btnExportImg = document.getElementById("btn-export-img");
  const btnToggleChat = document.getElementById("btn-toggle-chat");
  const btnSave = document.getElementById("btn-save");

  const btnPlay = document.getElementById("btn-play");
  const btnStepBack = document.getElementById("btn-step-back");
  const btnStepFwd = document.getElementById("btn-step-fwd");
  const btnMute = document.getElementById("btn-mute");
  const scrubber = document.getElementById("timeline-scrubber");
  const timeCur = document.getElementById("time-cur");
  const timeDur = document.getElementById("time-dur");
  const sceneMarkers = document.getElementById("scene-markers");
  const timelinePlayhead = document.getElementById("timeline-playhead");

  const emptySel = document.getElementById("empty-selection");
  const inspForm = document.getElementById("inspector-form");
  const selSelectorEl = document.getElementById("sel-selector");
  const selMetaEl = document.getElementById("sel-meta");
  const btnSelectParent = document.getElementById("btn-select-parent");

  const secText = document.getElementById("sec-text");
  const secTypo = document.getElementById("sec-typo");
  const fieldAlign = document.getElementById("field-align");
  const inpText = document.getElementById("inp-text");
  const btnPresetLight = document.getElementById("btn-preset-light");
  const btnPresetTeal = document.getElementById("btn-preset-teal");
  const btnPresetWhiteBold = document.getElementById("btn-preset-whitebold");
  const btnDetachWord = document.getElementById("btn-detach-word");

  const inpFontFamily = document.getElementById("inp-font-family");
  const inpFontWeight = document.getElementById("inp-font-weight");
  const inpFontSize = document.getElementById("inp-font-size");
  const inpFontSizeNum = document.getElementById("inp-font-size-num");
  const inpLineHeight = document.getElementById("inp-line-height");
  const inpFontStyle = document.getElementById("inp-font-style");
  const inpColor = document.getElementById("inp-color");

  const posAbsGrid = document.getElementById("pos-abs-grid");
  const posMarginGrid = document.getElementById("pos-margin-grid");
  const inpLeft = document.getElementById("inp-left");
  const inpTop = document.getElementById("inp-top");
  const inpMl = document.getElementById("inp-ml");
  const inpMr = document.getElementById("inp-mr");
  const inpMt = document.getElementById("inp-mt");
  const inpZoom = document.getElementById("inp-zoom");
  const zoomVal = document.getElementById("zoom-val");
  const inpRotate = document.getElementById("inp-rotate");
  const inpRotateNum = document.getElementById("inp-rotate-num");
  const btnRotReset = document.getElementById("btn-rot-reset");
  const btnCenterH = document.getElementById("btn-center-h");
  const btnCenterV = document.getElementById("btn-center-v");
  const btnToggleHide = document.getElementById("btn-toggle-hide");
  const btnDeleteEl = document.getElementById("btn-delete-el");
  const btnResetEl = document.getElementById("btn-reset-el");

  const layersListEl = document.getElementById("layers-list");
  const layersSearch = document.getElementById("layers-search");
  const layersShowHidden = document.getElementById("layers-show-hidden");
  const btnLayerEdit = document.getElementById("btn-layer-edit");
  const btnLayerCopy = document.getElementById("btn-layer-copy");
  const btnLayerPaste = document.getElementById("btn-layer-paste");
  const btnLayerZup = document.getElementById("btn-layer-zup");
  const btnLayerZdn = document.getElementById("btn-layer-zdn");
  const btnLayerDel = document.getElementById("btn-layer-del");

  const scenesList = document.getElementById("scenes-list");
  const captionsListEl = document.getElementById("captions-list");
  const capSearch = document.getElementById("cap-search");

  const engineSelect = document.getElementById("engine-select");
  const modelSelect = document.getElementById("model-select");
  const liveCtxPill = document.getElementById("live-ctx-pill");
  const btnCopyCtx = document.getElementById("btn-copy-ctx");
  const chatMessages = document.getElementById("chat-messages");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const chatSend = document.getElementById("chat-send");

  let projectMeta = null;
  let canvasWidth = null;
  let canvasHeight = null;
  let duration = 100;
  let currentTime = 0;
  let activeSceneId = null;
  let isPlaying = false;
  let isMuted = false;
  let guidesOn = true;
  let snapOn = true;
  let selectedInfo = null;
  let selectedItems = [];
  let layersList = [];
  let copiedStyle = null;
  let captionsList = [];
  let engines = [];

  let overrides = { version: 1, elements: {} };
  let undoStack = [];
  let redoStack = [];
  let isDirty = false;
  let pendingReloadTime = null;
  let textUndoArmed = true;
  let sliderUndoArmed = true;

  function announce(msg) {
    srLive.textContent = msg;
    setTimeout(() => {
      if (srLive.textContent === msg) srLive.textContent = "";
    }, 1200);
  }

  function postPlayer(msg) {
    iframe.contentWindow?.postMessage(msg, "*");
  }

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(2).padStart(5, "0");
    return `${String(m).padStart(2, "0")}:${rem}`;
  }

  function rgbToHex(rgb) {
    if (!rgb) return "#ffffff";
    if (rgb.startsWith("#")) return rgb;
    const m = rgb.match(/\d+/g);
    if (!m || m.length < 3) return "#ffffff";
    return "#" + m.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, "0")).join("");
  }

  function getCanvasSize() {
    return {
      width: canvasWidth || projectMeta?.width || 1080,
      height: canvasHeight || projectMeta?.height || 1920,
    };
  }

  function setSaveStatus(text, state = "ok") {
    if (!saveStatus) return;
    const lbl = saveStatus.querySelector(".save-text");
    if (lbl) lbl.textContent = text;
    else saveStatus.textContent = text;
    saveStatus.title = text;
    saveStatus.classList.toggle("dirty", state === "dirty");
    saveStatus.classList.toggle("error", state === "error");
  }

  function formatProjectLabel(slug) {
    if (!slug) return "";
    const clean = slug
      .replace(/^finales\//, "")
      .replace(/\/fuentes\/hyperframes$/, "")
      .replace(/\/hyperframes$/, "");
    return clean || slug;
  }

  function syncSizeSelectUI() {
    if (!canvasSizeSelect) return;
    const projW = projectMeta?.width || 1080;
    const projH = projectMeta?.height || 1920;
    const projOpt = canvasSizeSelect.querySelector('option[value="project"]');
    if (projOpt) projOpt.textContent = `Base · ${projW}×${projH}`;
    if (!canvasWidth || !canvasHeight || (canvasWidth === projW && canvasHeight === projH)) {
      canvasSizeSelect.value = "project";
      return;
    }
    const key = `${canvasWidth}x${canvasHeight}`;
    const match = [...canvasSizeSelect.options].find((o) => o.value === key);
    if (match) {
      canvasSizeSelect.value = key;
    } else {
      const cust = canvasSizeSelect.querySelector('option[value="custom"]');
      if (cust) cust.textContent = `${canvasWidth}×${canvasHeight}`;
      canvasSizeSelect.value = "custom";
    }
  }

  function applyCanvasSize(w, h, notify = true) {
    const projW = projectMeta?.width || 1080;
    const projH = projectMeta?.height || 1920;
    if (!w || !h || (w === projW && h === projH)) {
      canvasWidth = null;
      canvasHeight = null;
    } else {
      canvasWidth = Math.max(200, Math.min(4096, Math.round(Number(w))));
      canvasHeight = Math.max(200, Math.min(4096, Math.round(Number(h))));
    }
    const cur = getCanvasSize();
    syncSizeSelectUI();
    fitCanvas();
    if (notify) {
      postPlayer({ type: "studio:resize-stage", width: cur.width, height: cur.height });
      syncLiveState();
      announce(`Lienzo ajustado a ${cur.width} por ${cur.height} píxeles`);
    }
  }

  function fitCanvas() {
    const { width: w, height: h } = getCanvasSize();
    const pad = 28;
    const availW = Math.max(200, viewport.clientWidth - pad);
    const availH = Math.max(220, viewport.clientHeight - pad);
    const scale = Math.min(availW / w, availH / h);
    iframe.style.width = w + "px";
    iframe.style.height = h + "px";
    frameBox.style.width = Math.round(w * scale) + "px";
    frameBox.style.height = Math.round(h * scale) + "px";
    iframe.style.transform = `scale(${scale})`;
  }

  window.addEventListener("resize", fitCanvas);
  fitCanvas();

  // Paneles laterales redimensionables arrastrando el borde (Pointer Events + localStorage + teclado)
  const workspaceEl = document.querySelector(".workspace");
  const resizerLeft = document.getElementById("resizer-left");
  const resizerRight = document.getElementById("resizer-right");

  const MIN_PANEL_W = 240;
  const MAX_PANEL_W = 580;
  const DEF_LEFT_W = 310;
  const DEF_RIGHT_W = 350;

  let leftPanelW = Number(localStorage.getItem("braveslab_studio_left_w")) || DEF_LEFT_W;
  let rightPanelW = Number(localStorage.getItem("braveslab_studio_right_w")) || DEF_RIGHT_W;

  function applyPanelWidths() {
    const maxAllowed = Math.max(MIN_PANEL_W, Math.floor((window.innerWidth - 300) / 2));
    leftPanelW = Math.max(MIN_PANEL_W, Math.min(Math.min(MAX_PANEL_W, maxAllowed), leftPanelW));
    rightPanelW = Math.max(MIN_PANEL_W, Math.min(Math.min(MAX_PANEL_W, maxAllowed), rightPanelW));
    workspaceEl.style.setProperty("--left-w", leftPanelW + "px");
    workspaceEl.style.setProperty("--right-w", rightPanelW + "px");
    fitCanvas();
  }

  applyPanelWidths();

  function setupResizer(handle, side) {
    let dragging = null;

    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startW: side === "left" ? leftPanelW : rightPanelW,
      };
      handle.classList.add("dragging");
      document.body.classList.add("resizing-panels");
      handle.setPointerCapture?.(e.pointerId);
    });

    handle.addEventListener("pointermove", (e) => {
      if (!dragging || dragging.pointerId !== e.pointerId) return;
      const dx = e.clientX - dragging.startX;
      if (side === "left") {
        leftPanelW = dragging.startW + dx;
      } else {
        rightPanelW = dragging.startW - dx;
      }
      applyPanelWidths();
    });

    function endResize(e) {
      if (!dragging || (e && e.pointerId !== dragging.pointerId)) return;
      dragging = null;
      handle.classList.remove("dragging");
      document.body.classList.remove("resizing-panels");
      localStorage.setItem("braveslab_studio_left_w", String(Math.round(leftPanelW)));
      localStorage.setItem("braveslab_studio_right_w", String(Math.round(rightPanelW)));
      handle.releasePointerCapture?.(e?.pointerId);
    }

    handle.addEventListener("pointerup", endResize);
    handle.addEventListener("pointercancel", endResize);
    handle.addEventListener("lostpointercapture", () => {
      if (dragging) endResize();
    });

    handle.addEventListener("dblclick", () => {
      if (side === "left") leftPanelW = DEF_LEFT_W;
      else rightPanelW = DEF_RIGHT_W;
      applyPanelWidths();
      localStorage.setItem("braveslab_studio_left_w", String(leftPanelW));
      localStorage.setItem("braveslab_studio_right_w", String(rightPanelW));
    });

    handle.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const step = e.shiftKey ? 30 : 12;
      const delta = e.key === "ArrowRight" ? step : -step;
      if (side === "left") leftPanelW += delta;
      else rightPanelW -= delta;
      applyPanelWidths();
      localStorage.setItem("braveslab_studio_left_w", String(Math.round(leftPanelW)));
      localStorage.setItem("braveslab_studio_right_w", String(Math.round(rightPanelW)));
    });
  }

  setupResizer(resizerLeft, "left");
  setupResizer(resizerRight, "right");

  // Panel de Chat IA externo plegable (?embed=1 lo oculta por defecto para usar Antigravity IDE al lado)
  const urlParams = new URLSearchParams(window.location.search);
  const embedMode = urlParams.get("embed") === "1";
  const forceChat = urlParams.get("chat") === "1";
  const savedChatPref = localStorage.getItem("braveslab_studio_chat_open");
  let chatOpen = forceChat ? true : embedMode ? false : savedChatPref !== "false";

  function applyChatVisibility() {
    workspaceEl.classList.toggle("chat-hidden", !chatOpen);
    btnToggleChat.setAttribute("aria-pressed", String(chatOpen));
    fitCanvas();
  }

  applyChatVisibility();

  btnToggleChat.addEventListener("click", () => {
    chatOpen = !chatOpen;
    localStorage.setItem("braveslab_studio_chat_open", String(chatOpen));
    applyChatVisibility();
  });

  // Auto-recarga en vivo (SSE) cuando el agente edita compositions/*.html o index.html desde Antigravity IDE
  try {
    const evSource = new EventSource("/api/events");
    evSource.addEventListener("reload", async () => {
      if (isPlaying) postPlayer({ type: "studio:pause" });
      await loadProjectAndOverrides();
      reloadCanvasAtCurrentTime();
      setSaveStatus("Actualizado desde IDE ✓", "ok");
    });
  } catch (_) {}

  // Selección por recuadro (marquee) desde fuera del canvas (o clic simple para deseleccionar)
  const canvasMarquee = document.getElementById("canvas-marquee");
  let vpMarquee = null;

  function toStageRect(x1, y1, x2, y2) {
    const fb = frameBox.getBoundingClientRect();
    const { width: stageW, height: stageH } = getCanvasSize();
    const sx = stageW / Math.max(1, fb.width);
    const sy = stageH / Math.max(1, fb.height);
    const l = Math.min(x1, x2);
    const t = Math.min(y1, y2);
    const r = Math.max(x1, x2);
    const b = Math.max(y1, y2);
    return {
      left: (l - fb.left) * sx,
      top: (t - fb.top) * sy,
      right: (r - fb.left) * sx,
      bottom: (b - fb.top) * sy,
    };
  }

  viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target !== viewport) return;
    e.preventDefault();
    vpMarquee = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      additive: e.shiftKey,
      moved: false,
    };
    viewport.setPointerCapture?.(e.pointerId);
    document.body.classList.add("marquee-selecting");
    postPlayer({ type: "studio:marquee-start", additive: e.shiftKey });
  });

  viewport.addEventListener("pointermove", (e) => {
    if (!vpMarquee || vpMarquee.pointerId !== e.pointerId) return;
    vpMarquee.curX = e.clientX;
    vpMarquee.curY = e.clientY;
    const dx = vpMarquee.curX - vpMarquee.startX;
    const dy = vpMarquee.curY - vpMarquee.startY;
    if (!vpMarquee.moved && Math.hypot(dx, dy) < 5) return;
    vpMarquee.moved = true;

    const l = Math.min(vpMarquee.startX, vpMarquee.curX);
    const t = Math.min(vpMarquee.startY, vpMarquee.curY);
    const w = Math.abs(dx);
    const h = Math.abs(dy);
    if (canvasMarquee) {
      canvasMarquee.hidden = false;
      canvasMarquee.style.left = l + "px";
      canvasMarquee.style.top = t + "px";
      canvasMarquee.style.width = w + "px";
      canvasMarquee.style.height = h + "px";
    }
    postPlayer({
      type: "studio:marquee-select",
      rect: toStageRect(vpMarquee.startX, vpMarquee.startY, vpMarquee.curX, vpMarquee.curY),
      additive: vpMarquee.additive,
      final: false,
    });
  });

  function finishVpMarquee(e) {
    if (!vpMarquee || (e && e.pointerId !== vpMarquee.pointerId)) return;
    const state = vpMarquee;
    vpMarquee = null;
    if (canvasMarquee) canvasMarquee.hidden = true;
    document.body.classList.remove("marquee-selecting");
    viewport.releasePointerCapture?.(state.pointerId);

    if (!state.moved) {
      if (!state.additive) {
        postPlayer({ type: "studio:select-selector", selector: null });
        populateInspector(null, []);
      }
      return;
    }
    postPlayer({
      type: "studio:marquee-select",
      rect: toStageRect(state.startX, state.startY, state.curX, state.curY),
      additive: state.additive,
      final: true,
    });
  }

  viewport.addEventListener("pointerup", finishVpMarquee);
  viewport.addEventListener("pointercancel", finishVpMarquee);
  viewport.addEventListener("lostpointercapture", () => {
    if (vpMarquee) finishVpMarquee(null);
  });

  function switchTab(tabName) {
    document.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === tabName;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".tab-body").forEach((p) => {
      p.classList.toggle("active", p.id === "tab-" + tabName);
    });
  }

  // Tabs
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  function updateHistoryButtons() {
    btnUndo.disabled = undoStack.length === 0;
    btnRedo.disabled = redoStack.length === 0;
  }

  function pushUndo() {
    const snap = JSON.stringify(overrides);
    if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function performUndo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(overrides));
    overrides = JSON.parse(undoStack.pop());
    updateHistoryButtons();
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    announce("Cambio deshecho");
  }

  function performRedo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(overrides));
    overrides = JSON.parse(redoStack.pop());
    updateHistoryButtons();
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    announce("Cambio rehecho");
  }

  let autosaveTimer = null;
  let saveInFlight = false;
  let saveQueued = false;

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      if (isDirty) saveOverrides({ silent: true });
    }, 700);
  }

  function markDirty(dirty = true) {
    isDirty = dirty;
    setSaveStatus(dirty ? "Guardando…" : "Autoguardado ✓", dirty ? "dirty" : "ok");
    if (dirty) scheduleAutosave();
    else clearTimeout(autosaveTimer);
  }

  function ensureEntry(selector) {
    if (!overrides.elements[selector]) {
      overrides.elements[selector] = { style: {} };
    }
    if (!overrides.elements[selector].style) {
      overrides.elements[selector].style = {};
    }
    return overrides.elements[selector];
  }

  function applyOverridesLive(recordUndo = false) {
    if (recordUndo) pushUndo();
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  }

  async function saveOverrides({ silent = false } = {}) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (saveInFlight) {
      saveQueued = true;
      return;
    }
    saveInFlight = true;
    setSaveStatus("Guardando…", "dirty");
    try {
      const payload = JSON.stringify(overrides);
      const res = await fetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });
      const data = await res.json();
      if (data.ok) {
        if (JSON.stringify(overrides) === payload) {
          markDirty(false);
        } else {
          saveQueued = true;
        }
        if (!silent) announce("Cambios guardados");
      } else {
        setSaveStatus("Error al guardar", "error");
      }
    } catch (_) {
      setSaveStatus("Error de conexión", "error");
    } finally {
      saveInFlight = false;
      if (saveQueued) {
        saveQueued = false;
        scheduleAutosave();
      }
    }
  }

  function flushOverridesBeacon() {
    if (!isDirty || !navigator.sendBeacon) return;
    try {
      const blob = new Blob([JSON.stringify(overrides)], { type: "application/json" });
      navigator.sendBeacon("/api/overrides", blob);
    } catch (_) {}
  }
  window.addEventListener("beforeunload", flushOverridesBeacon);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushOverridesBeacon();
  });

  // Sincronizar estado vivo con el servidor para que Antigravity u otros agentes sepan que selecciono el usuario
  let stateTimer = null;
  function syncLiveState() {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => {
      const curSize = getCanvasSize();
      fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          time: currentTime,
          activeSceneId,
          canvasWidth: curSize.width,
          canvasHeight: curSize.height,
          selected: selectedInfo,
        }),
      }).catch(() => {});
    }, 150);
  }

  function updateContextPill() {
    const sc = activeSceneId || "global";
    const tm = currentTime.toFixed(2) + "s";
    if (selectedItems.length > 1) {
      liveCtxPill.textContent = `${sc} · ${tm} · ${selectedItems.length} elementos seleccionados`;
    } else if (selectedInfo) {
      const txt = selectedInfo.text ? ` ("${selectedInfo.text.slice(0, 22)}")` : "";
      liveCtxPill.textContent = `${sc} · ${tm} · ${selectedInfo.selector}${txt}`;
    } else {
      liveCtxPill.textContent = `${sc} · ${tm} · Sin elemento seleccionado`;
    }
  }

  function updateLayerActionButtons() {
    const hasSel = selectedItems.length > 0;
    btnLayerEdit.disabled = !hasSel;
    btnLayerCopy.disabled = !hasSel;
    btnLayerPaste.disabled = !hasSel || !copiedStyle;
    btnLayerZup.disabled = !hasSel;
    btnLayerZdn.disabled = !hasSel;
    btnLayerDel.disabled = !hasSel;
  }

  function layerIconSvg(kind) {
    if (kind === "image") {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
    }
    if (kind === "ribbon") {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 8h18M3 16h18"/></svg>';
    }
    if (kind === "caption-row" || kind === "caption-word" || kind === "text") {
      return "T";
    }
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>';
  }

  let layerDrag = null;
  const tabLayersEl = document.getElementById("tab-layers");
  const prefersReducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function moveNodeBefore(container, item, refNode) {
    if ("moveBefore" in Element.prototype && typeof container.moveBefore === "function") {
      try {
        container.moveBefore(item, refNode || null);
        return true;
      } catch (_) {}
    }
    if (refNode) refNode.before(item);
    else container.append(item);
    return false;
  }

  function animateFlip(nodes, beforeRects, skipSet = null) {
    if (prefersReducedMotion()) return;
    for (const node of nodes) {
      if (skipSet && skipSet.has(node)) continue;
      const prev = beforeRects.get(node);
      if (!prev) continue;
      const next = node.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      node.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }],
        { duration: 170, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }
  }

  function getFilteredLayers() {
    const q = (layersSearch.value || "").trim().toLowerCase();
    const showHidden = layersShowHidden.checked;
    const selSet = new Set(selectedItems.map((it) => it.selector));
    return layersList.filter((item) => {
      if (!showHidden && !item.visibleNow && !selSet.has(item.selector)) return false;
      if (q && !item.label.toLowerCase().includes(q) && !item.selector.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function commitLayerOrder(orderedSelectors, announceMsg = "") {
    if (!orderedSelectors.length) return;
    const bySel = new Map(layersList.map((it) => [it.selector, it]));
    pushUndo();
    const n = orderedSelectors.length;
    // Asigna z-index descendente limpio (top = mas delante, bottom = mas detras) por encima del fondo (0)
    orderedSelectors.forEach((sel, idx) => {
      const entry = ensureEntry(sel);
      const info = bySel.get(sel);
      const nextZ = 20 + (n - 1 - idx) * 10;
      entry.style.zIndex = String(nextZ);
      if (info && info.position === "static" && !entry.style.position) {
        entry.style.position = "relative";
      }
      if (info) info.zIndex = nextZ;
    });
    // Actualiza el orden local de layersList para evitar parpadeo antes del sync del player
    const rank = new Map(orderedSelectors.map((sel, i) => [sel, i]));
    layersList.sort((a, b) => {
      const ra = rank.has(a.selector) ? rank.get(a.selector) : 9999;
      const rb = rank.has(b.selector) ? rank.get(b.selector) : 9999;
      if (ra !== rb) return ra - rb;
      return (b.zIndex || 0) - (a.zIndex || 0);
    });
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    if (announceMsg) announce(announceMsg);
  }

  function moveLayerByStep(selector, delta, refocusHandle = false) {
    const rows = [...layersListEl.querySelectorAll(".layer-row")];
    const idx = rows.findIndex((r) => r.dataset.selector === selector);
    if (idx === -1) return false;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= rows.length) return false;

    const beforeRects = new Map(rows.map((r) => [r, r.getBoundingClientRect()]));
    const item = rows[idx];
    const refNode = delta < 0 ? rows[targetIdx] : rows[targetIdx].nextElementSibling;
    const usedMoveBefore = moveNodeBefore(layersListEl, item, refNode);
    item.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (refocusHandle && !usedMoveBefore) {
      item.querySelector(".layer-drag")?.focus({ preventScroll: true });
    }
    animateFlip(rows, beforeRects);

    const ordered = [...layersListEl.querySelectorAll(".layer-row")].map((r) => r.dataset.selector);
    const label = item.querySelector(".layer-name")?.textContent || selector;
    commitLayerOrder(ordered, `Capa "${label}" movida a la posición ${targetIdx + 1} de ${ordered.length}`);
    return true;
  }

  function updateDropMarker(drag, clientY) {
    const rows = [...layersListEl.querySelectorAll(".layer-row")];
    const listRect = layersListEl.getBoundingClientRect();
    const clampedY = Math.max(listRect.top, Math.min(listRect.bottom, clientY));
    const relY = clampedY - listRect.top + layersListEl.scrollTop - layersListEl.clientTop;

    let refNode = null;
    for (const row of rows) {
      if (row === drag.item) continue;
      const mid = row.offsetTop + row.offsetHeight / 2;
      if (relY < mid) {
        refNode = row;
        break;
      }
    }

    // Saltar no-op (misma posicion actual del elemento)
    const isNoOp = refNode === drag.item.nextElementSibling || (!refNode && !drag.item.nextElementSibling);
    drag.refNode = isNoOp ? undefined : refNode;

    if (isNoOp) {
      layersListEl.removeAttribute("data-drop");
      return;
    }

    const prevNode = refNode ? refNode.previousElementSibling : rows[rows.length - 1];
    const prevActual = prevNode === drag.item ? prevNode.previousElementSibling : prevNode;
    let markerY;
    if (prevActual && refNode) {
      const pr = prevActual.getBoundingClientRect();
      const nr = refNode.getBoundingClientRect();
      markerY = (pr.bottom + nr.top) / 2;
    } else if (refNode) {
      markerY = refNode.getBoundingClientRect().top - 3;
    } else if (prevActual) {
      markerY = prevActual.getBoundingClientRect().bottom + 3;
    } else {
      markerY = listRect.top;
    }

    layersListEl.setAttribute("data-drop", "");
    layersListEl.style.setProperty("--drop-x", `${listRect.left + 4}px`);
    layersListEl.style.setProperty("--drop-y", `${markerY}px`);
    layersListEl.style.setProperty("--drop-w", `${Math.max(40, listRect.width - 8)}px`);
  }

  function startLayerAutoScroll(drag) {
    let lastTs = performance.now();
    const step = (ts) => {
      if (!layerDrag || layerDrag !== drag) return;
      const dt = Math.min(48, ts - lastTs) / 1000;
      lastTs = ts;
      const scroller = tabLayersEl;
      if (scroller && scroller.scrollHeight > scroller.clientHeight) {
        const rect = scroller.getBoundingClientRect();
        const edge = Math.min(drag.itemHeight, rect.height / 3);
        let speed = 0;
        if (drag.lastClientY < rect.top + edge) {
          const depth = rect.top + edge - drag.lastClientY;
          speed = -Math.min(620, Math.max(90, depth * 7));
        } else if (drag.lastClientY > rect.bottom - edge) {
          const depth = drag.lastClientY - (rect.bottom - edge);
          speed = Math.min(620, Math.max(90, depth * 7));
        }
        if (speed !== 0) {
          const prevScroll = scroller.scrollTop;
          scroller.scrollTop += speed * dt;
          if (scroller.scrollTop !== prevScroll) {
            const dy = drag.lastClientY - drag.startClientY + (scroller.scrollTop - drag.startScrollTop);
            drag.item.style.translate = `0px ${dy}px`;
            updateDropMarker(drag, drag.lastClientY);
          }
        }
      }
      drag.rafId = requestAnimationFrame(step);
    };
    drag.rafId = requestAnimationFrame(step);
  }

  function finishLayerDrag(commit) {
    const drag = layerDrag;
    if (!drag) return;
    layerDrag = null;
    if (drag.rafId) cancelAnimationFrame(drag.rafId);

    document.documentElement.classList.remove("is-reordering-layers");
    layersListEl.removeAttribute("data-drop");
    layersListEl.style.removeProperty("--drop-x");
    layersListEl.style.removeProperty("--drop-y");
    layersListEl.style.removeProperty("--drop-w");

    const item = drag.item;
    const rows = [...layersListEl.querySelectorAll(".layer-row")];
    const releasedRect = item.getBoundingClientRect();
    const beforeRects = new Map(rows.map((r) => [r, r.getBoundingClientRect()]));

    item.getAnimations().forEach((a) => a.finish());
    item.style.translate = "";

    let changed = false;
    if (commit && drag.refNode !== undefined) {
      moveNodeBefore(layersListEl, item, drag.refNode);
      changed = true;
    }

    item.scrollIntoView({ block: "nearest", inline: "nearest" });
    const finalRect = item.getBoundingClientRect();
    const dropDx = releasedRect.left - finalRect.left;
    const dropDy = releasedRect.top - finalRect.top;

    if (!prefersReducedMotion() && (Math.abs(dropDx) > 0.5 || Math.abs(dropDy) > 0.5)) {
      const anim = item.animate(
        [{ translate: `${dropDx}px ${dropDy}px` }, { translate: "0px 0px" }],
        { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      anim.onfinish = () => {
        if (!layerDrag || layerDrag.item !== item) item.classList.remove("is-dragging");
      };
    } else {
      item.classList.remove("is-dragging");
    }

    if (changed) {
      animateFlip(rows, beforeRects, new Set([item]));
      const ordered = [...layersListEl.querySelectorAll(".layer-row")].map((r) => r.dataset.selector);
      const newIndex = ordered.indexOf(item.dataset.selector);
      const label = item.querySelector(".layer-name")?.textContent || item.dataset.selector;
      commitLayerOrder(ordered, `Capa "${label}" movida a la posición ${newIndex + 1} de ${ordered.length}`);
    } else if (!commit) {
      announce("Reordenación cancelada");
    }
  }

  document.addEventListener("pointermove", (ev) => {
    if (!layerDrag || ev.pointerId !== layerDrag.pointerId) return;
    layerDrag.lastClientY = ev.clientY;
    const scrollDelta = (tabLayersEl ? tabLayersEl.scrollTop : 0) - layerDrag.startScrollTop;
    const dy = ev.clientY - layerDrag.startClientY + scrollDelta;
    layerDrag.item.style.translate = `0px ${dy}px`;
    updateDropMarker(layerDrag, ev.clientY);
  });

  document.addEventListener("pointerup", (ev) => {
    if (!layerDrag || ev.pointerId !== layerDrag.pointerId) return;
    finishLayerDrag(true);
  });

  document.addEventListener("pointercancel", (ev) => {
    if (!layerDrag || ev.pointerId !== layerDrag.pointerId) return;
    finishLayerDrag(false);
  });

  document.addEventListener("keydown", (ev) => {
    if (layerDrag && ev.key === "Escape") {
      ev.preventDefault();
      finishLayerDrag(false);
    }
  });

  function renderLayersList() {
    if (layerDrag) return;
    const selSet = new Set(selectedItems.map((it) => it.selector));
    layersListEl.innerHTML = "";
    const filtered = getFilteredLayers();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "empty-sub";
      empty.style.padding = "12px 4px";
      empty.textContent = "No hay capas visibles en este segundo.";
      layersListEl.appendChild(empty);
      updateLayerActionButtons();
      return;
    }

    for (const item of filtered) {
      const isSel = selSet.has(item.selector);
      const ov = overrides.elements[item.selector];
      const isHiddenOv = Boolean(ov?.hidden || ov?.deleted);

      const row = document.createElement("div");
      row.className =
        "layer-row" +
        (item.indent ? " indent" : "") +
        (isSel ? " selected" : "") +
        (!item.visibleNow || isHiddenOv ? " dimmed" : "");
      row.dataset.selector = item.selector;

      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "layer-drag";
      handle.title = "Arrastrar para reordenar capa (o Alt+↑ / Alt+↓)";
      handle.setAttribute("aria-label", `Reordenar capa ${item.label}`);
      handle.innerHTML =
        '<svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="2.5" r="1.25"/><circle cx="8.5" cy="2.5" r="1.25"/><circle cx="3.5" cy="7" r="1.25"/><circle cx="8.5" cy="7" r="1.25"/><circle cx="3.5" cy="11.5" r="1.25"/><circle cx="8.5" cy="11.5" r="1.25"/></svg>';

      handle.addEventListener("click", (ev) => ev.stopPropagation());
      handle.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0 || layerDrag) return;
        ev.preventDefault();
        ev.stopPropagation();
        try { handle.setPointerCapture(ev.pointerId); } catch (_) {}
        row.getAnimations().forEach((a) => a.finish());
        row.classList.add("is-dragging");
        document.documentElement.classList.add("is-reordering-layers");
        layerDrag = {
          pointerId: ev.pointerId,
          handle,
          item: row,
          itemHeight: row.offsetHeight || 42,
          startClientY: ev.clientY,
          lastClientY: ev.clientY,
          startScrollTop: tabLayersEl ? tabLayersEl.scrollTop : 0,
          refNode: undefined,
          rafId: null,
        };
        updateDropMarker(layerDrag, ev.clientY);
        startLayerAutoScroll(layerDrag);
      });
      handle.addEventListener("lostpointercapture", () => {
        if (layerDrag && layerDrag.handle === handle) finishLayerDrag(true);
      });
      handle.addEventListener("keydown", (ev) => {
        if (ev.altKey && ev.key === "ArrowUp") {
          ev.preventDefault();
          moveLayerByStep(item.selector, -1, true);
        } else if (ev.altKey && ev.key === "ArrowDown") {
          ev.preventDefault();
          moveLayerByStep(item.selector, 1, true);
        }
      });

      const ico = document.createElement("span");
      ico.className = "layer-ico";
      ico.innerHTML = layerIconSvg(item.kind);

      const infoBox = document.createElement("div");
      infoBox.className = "layer-info";
      const nm = document.createElement("div");
      nm.className = "layer-name";
      nm.textContent = ov?.deleted ? `${item.label} (eliminado)` : item.label;
      const sb = document.createElement("div");
      sb.className = "layer-sub";
      sb.textContent = `${item.compId === "captions" ? "sub" : item.compId} · ${item.selector}`;
      infoBox.append(nm, sb);

      const zBadge = document.createElement("span");
      zBadge.className = "layer-z";
      zBadge.title = `Orden z-index: ${item.zIndex}`;
      zBadge.textContent = `z${item.zIndex}`;

      const eye = document.createElement("button");
      eye.type = "button";
      eye.className = "layer-eye" + (isHiddenOv ? " is-hidden" : "");
      eye.title = ov?.deleted ? "Restaurar elemento eliminado" : isHiddenOv ? "Mostrar capa" : "Ocultar capa";
      eye.setAttribute("aria-label", eye.title);
      eye.innerHTML = isHiddenOv
        ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
        : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';

      eye.addEventListener("click", (ev) => {
        ev.stopPropagation();
        pushUndo();
        const entry = ensureEntry(item.selector);
        if (entry.deleted) {
          delete entry.deleted;
          delete entry.hidden;
        } else {
          entry.hidden = !entry.hidden;
        }
        postPlayer({ type: "studio:overrides", data: overrides });
        markDirty(true);
        renderLayersList();
      });

      row.addEventListener("mouseenter", () => {
        if (!layerDrag) postPlayer({ type: "studio:hover-selector", selector: item.selector });
      });
      row.addEventListener("mouseleave", () => {
        if (!layerDrag) postPlayer({ type: "studio:hover-selector", selector: null });
      });

      row.addEventListener("click", (ev) => {
        const additive = ev.shiftKey || ev.metaKey || ev.ctrlKey;
        postPlayer({ type: "studio:select-selector", selector: item.selector, additive });
      });

      row.append(handle, ico, infoBox, zBadge, eye);
      layersListEl.appendChild(row);
    }
    updateLayerActionButtons();
  }

  layersSearch.addEventListener("input", renderLayersList);
  layersShowHidden.addEventListener("change", renderLayersList);

  btnLayerEdit.addEventListener("click", () => switchTab("inspector"));

  btnLayerCopy.addEventListener("click", () => {
    if (!selectedInfo) return;
    const ovSt = overrides.elements[selectedInfo.selector]?.style || {};
    const cs = selectedInfo.computed || {};
    copiedStyle = {
      color: ovSt.color || rgbToHex(cs.color || "#ffffff"),
      fontWeight: ovSt.fontWeight || cs.fontWeight || "400",
      fontSize: ovSt.fontSize || cs.fontSize || "48px",
      fontFamily: ovSt.fontFamily || cs.fontFamily || "",
      fontStyle: ovSt.fontStyle || cs.fontStyle || "normal",
    };
    const old = btnLayerCopy.textContent;
    btnLayerCopy.textContent = "Copiado ✓";
    setTimeout(() => (btnLayerCopy.textContent = old), 1200);
    updateLayerActionButtons();
  });

  btnLayerPaste.addEventListener("click", () => {
    const list = targetList();
    if (!list.length || !copiedStyle) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      Object.assign(entry.style, copiedStyle);
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    announce("Estilos pegados");
  });

  function shiftLayerZ(stepDir) {
    // stepDir = -1 sube una posicion en la lista (mas delante); +1 baja una posicion (mas detras)
    const list = targetList();
    if (!list.length) return;
    const rows = [...layersListEl.querySelectorAll(".layer-row")];
    const ordered = rows.map((r) => r.dataset.selector);
    const selSet = new Set(list.map((it) => it.selector));

    let moved = false;
    if (stepDir < 0) {
      for (let i = 1; i < ordered.length; i++) {
        if (selSet.has(ordered[i]) && !selSet.has(ordered[i - 1])) {
          [ordered[i - 1], ordered[i]] = [ordered[i], ordered[i - 1]];
          moved = true;
        }
      }
    } else {
      for (let i = ordered.length - 2; i >= 0; i--) {
        if (selSet.has(ordered[i]) && !selSet.has(ordered[i + 1])) {
          [ordered[i + 1], ordered[i]] = [ordered[i], ordered[i + 1]];
          moved = true;
        }
      }
    }
    if (!moved) return;
    commitLayerOrder(ordered, stepDir < 0 ? "Capa subida delante" : "Capa bajada detrás");
    renderLayersList();
  }

  btnLayerZup.addEventListener("click", () => shiftLayerZ(-1));
  btnLayerZdn.addEventListener("click", () => shiftLayerZ(1));

  function deleteSelected() {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      entry.deleted = true;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    postPlayer({ type: "studio:select-selector", selector: null });
    populateInspector(null, []);
    markDirty(true);
    announce("Elemento eliminado. Pulsa Ctrl+Z para deshacer.");
  }

  btnLayerDel.addEventListener("click", deleteSelected);
  btnDeleteEl.addEventListener("click", deleteSelected);

  function isEntryDetached(selector) {
    const entry = overrides.elements[selector];
    if (!entry) return false;
    if (entry.detached === false) return false;
    if (entry.detached) return true;
    const st = entry.style || {};
    const hasOwnOffset =
      (st.left && st.left !== "0px" && st.left !== "auto") ||
      (st.top && st.top !== "0px" && st.top !== "auto");
    return Boolean(
      st.fontSize || st.fontWeight || st.fontStyle || st.color || st.fontFamily || st.zoom || st.rotate || hasOwnOffset
    );
  }

  function populateInspector(info, items = null) {
    selectedInfo = info;
    selectedItems = Array.isArray(items) ? items : info ? [info] : [];
    updateContextPill();
    syncLiveState();
    renderLayersList();

    if (!info) {
      emptySel.hidden = false;
      inspForm.hidden = true;
      return;
    }

    emptySel.hidden = true;
    inspForm.hidden = false;

    const multi = selectedItems.length > 1;
    const ov = overrides.elements[info.selector] || { style: {} };
    const st = ov.style || {};
    const cs = info.computed || {};
    const isItemText = (it) =>
      Boolean(it && (it.canEditText || it.kind === "text" || it.kind === "caption-word" || it.kind === "caption-row"));
    const hasTextSelection = multi ? selectedItems.some(isItemText) : isItemText(info);

    if (multi) {
      selSelectorEl.textContent = `${selectedItems.length} elementos seleccionados`;
      selMetaEl.textContent = selectedItems.map((it) => it.selector).join(" · ");
      btnSelectParent.hidden = true;
      btnSelectParent.disabled = true;
      secText.hidden = true;
      secTypo.hidden = !hasTextSelection;
      if (fieldAlign) fieldAlign.hidden = !hasTextSelection;
    } else {
      selSelectorEl.textContent = info.selector;
      selMetaEl.textContent = `${info.compId || "escena"} · ${info.kind} · ${info.rect.width}×${info.rect.height}px`;
      btnSelectParent.hidden = !info.parentSelector;
      btnSelectParent.disabled = !info.parentSelector;
      secText.hidden = !info.canEditText;
      secTypo.hidden = !hasTextSelection;
      if (fieldAlign) {
        fieldAlign.hidden = !hasTextSelection || info.kind === "caption-word";
      }
      if (info.canEditText) {
        inpText.value = typeof ov.text === "string" ? ov.text : info.text || "";
      }
      if (info.kind === "caption-word") {
        btnDetachWord.hidden = false;
        const det = isEntryDetached(info.selector);
        btnDetachWord.setAttribute("aria-pressed", String(det));
        btnDetachWord.textContent = det ? "Desvinculada ✓" : "Desvincular";
      } else {
        btnDetachWord.hidden = true;
      }
    }

    const fs = parseInt(st.fontSize || cs.fontSize || "48", 10) || 48;
    inpFontSize.value = Math.min(200, Math.max(16, fs));
    inpFontSizeNum.value = fs;
    inpFontWeight.value = st.fontWeight || "";
    inpFontFamily.value = st.fontFamily || "";
    inpFontStyle.value = st.fontStyle || "";
    inpLineHeight.value = st.lineHeight || "";
    inpColor.value = rgbToHex(st.color || cs.color || "#ffffff");

    const curAlign = st.textAlign || (st.alignSelf === "flex-start" ? "left" : st.alignSelf === "flex-end" ? "right" : st.alignSelf === "center" ? "center" : cs.textAlign);
    document.querySelectorAll(".seg-btn").forEach((b) => {
      const on = b.dataset.align === curAlign;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });

    const isAbs = cs.position === "absolute" || cs.position === "fixed";
    posAbsGrid.hidden = multi || !isAbs;
    posMarginGrid.hidden = multi || isAbs;

    if (!multi && isAbs) {
      inpLeft.value = parseInt(st.left || cs.left || info.rect.left, 10) || 0;
      inpTop.value = parseInt(st.top || cs.top || info.rect.top, 10) || 0;
    } else if (!multi) {
      inpMl.value = parseInt(st.marginLeft || cs.marginLeft || "0", 10) || 0;
      inpMr.value = parseInt(st.marginRight || cs.marginRight || "0", 10) || 0;
      inpMt.value = parseInt(st.marginTop || cs.marginTop || "0", 10) || 0;
    }

    const zm = Math.round((parseFloat(st.zoom || cs.zoom || "1") || 1) * 100);
    inpZoom.value = Math.min(260, Math.max(20, zm));
    zoomVal.textContent = zm + "%";

    const rotRaw = st.rotate || cs.rotate || "0deg";
    const rotDeg = rotRaw === "none" ? 0 : Math.round(parseFloat(rotRaw) || 0);
    inpRotate.value = Math.min(180, Math.max(-180, rotDeg));
    inpRotateNum.value = rotDeg;

    btnToggleHide.textContent = ov.hidden ? "Mostrar" : "Ocultar";
  }

  function targetList() {
    return selectedItems.length ? selectedItems : selectedInfo ? [selectedInfo] : [];
  }

  const WORD_DETACH_PROPS = new Set(["fontSize", "fontWeight", "fontStyle", "color", "fontFamily", "zoom", "rotate"]);

  function setStyleProp(prop, val, recordUndo = true) {
    const list = targetList();
    if (!list.length) return;
    if (recordUndo) pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      if (val === "" || val === null || val === undefined) {
        delete entry.style[prop];
      } else {
        entry.style[prop] = val;
        if (item.kind === "caption-word" && WORD_DETACH_PROPS.has(prop) && entry.detached === false) {
          delete entry.detached;
        }
      }
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  }

  // Inspector bindings
  inpText.addEventListener("focus", () => { textUndoArmed = true; });
  inpText.addEventListener("input", () => {
    if (!selectedInfo) return;
    if (textUndoArmed) {
      pushUndo();
      textUndoArmed = false;
    }
    const entry = ensureEntry(selectedInfo.selector);
    entry.text = inpText.value;
    selectedInfo.text = inpText.value;
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    updateContextPill();
  });
  inpText.addEventListener("blur", () => { textUndoArmed = true; });

  btnPresetLight.addEventListener("click", () => {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      entry.style.color = "#ffffff";
      entry.style.fontWeight = "200";
      entry.style.fontSize = "56px";
      if (item.kind === "caption-word" && entry.detached === false) delete entry.detached;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  btnPresetTeal.addEventListener("click", () => {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      entry.style.color = "#01b7af";
      entry.style.fontWeight = "800";
      entry.style.fontSize = "98px";
      if (item.kind === "caption-word" && entry.detached === false) delete entry.detached;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  btnPresetWhiteBold.addEventListener("click", () => {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      entry.style.color = "#ffffff";
      entry.style.fontWeight = "800";
      if (item.kind === "caption-word" && entry.detached === false) delete entry.detached;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  inpFontFamily.addEventListener("change", () => setStyleProp("fontFamily", inpFontFamily.value));
  inpFontWeight.addEventListener("change", () => setStyleProp("fontWeight", inpFontWeight.value));
  inpFontStyle.addEventListener("change", () => setStyleProp("fontStyle", inpFontStyle.value));
  inpLineHeight.addEventListener("change", () => setStyleProp("lineHeight", inpLineHeight.value));

  inpFontSize.addEventListener("pointerdown", () => { sliderUndoArmed = true; });
  inpFontSize.addEventListener("input", () => {
    if (sliderUndoArmed) { pushUndo(); sliderUndoArmed = false; }
    inpFontSizeNum.value = inpFontSize.value;
    setStyleProp("fontSize", inpFontSize.value + "px", false);
  });
  inpFontSize.addEventListener("change", () => { sliderUndoArmed = true; });
  inpFontSizeNum.addEventListener("change", () => {
    inpFontSize.value = Math.min(200, Math.max(16, Number(inpFontSizeNum.value) || 48));
    setStyleProp("fontSize", inpFontSizeNum.value + "px", true);
  });

  document.querySelectorAll(".swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      inpColor.value = sw.dataset.color;
      setStyleProp("color", sw.dataset.color, true);
    });
  });
  inpColor.addEventListener("focus", () => { sliderUndoArmed = true; });
  inpColor.addEventListener("input", () => {
    if (sliderUndoArmed) { pushUndo(); sliderUndoArmed = false; }
    setStyleProp("color", inpColor.value, false);
  });
  inpColor.addEventListener("change", () => { sliderUndoArmed = true; });

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!selectedInfo) return;
      pushUndo();
      const align = btn.dataset.align;
      const entry = ensureEntry(selectedInfo.selector);
      if (selectedInfo.kind === "caption-row") {
        entry.style.alignSelf = align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
        if (align === "center") {
          entry.style.marginLeft = "0px";
          entry.style.marginRight = "0px";
        }
      } else {
        entry.style.textAlign = align;
      }
      document.querySelectorAll(".seg-btn").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      postPlayer({ type: "studio:overrides", data: overrides });
      markDirty(true);
    });
  });

  inpLeft.addEventListener("change", () => {
    setStyleProp("left", inpLeft.value + "px", true);
    setStyleProp("right", "auto", false);
  });
  inpTop.addEventListener("change", () => setStyleProp("top", inpTop.value + "px", true));
  inpMl.addEventListener("change", () => setStyleProp("marginLeft", inpMl.value + "px", true));
  inpMr.addEventListener("change", () => setStyleProp("marginRight", inpMr.value + "px", true));
  inpMt.addEventListener("change", () => setStyleProp("marginTop", inpMt.value + "px", true));

  let zoomAnchors = null;

  function captureZoomAnchors() {
    zoomAnchors = new Map();
    for (const item of targetList()) {
      const entry = ensureEntry(item.selector);
      const st = entry.style;
      const cs = item.computed || {};
      const oldZ = parseFloat(st.zoom || cs.zoom || "1") || 1;
      const isAbs = (st.position || cs.position) === "absolute";
      if (!isAbs || oldZ <= 0) continue;

      const baseW = parseFloat(cs.width) || (item.rect?.width || 0) / oldZ;
      const baseH = parseFloat(cs.height) || (item.rect?.height || 0) / oldZ;
      if (!isFinite(baseW) || !isFinite(baseH) || baseW <= 0 || baseH <= 0) continue;

      const rawL = st.left !== undefined ? parseFloat(st.left) : parseFloat(cs.left);
      const rawT = st.top !== undefined ? parseFloat(st.top) : parseFloat(cs.top);
      const rawMl = st.marginLeft !== undefined ? parseFloat(st.marginLeft) : parseFloat(cs.marginLeft);
      const rawMt = st.marginTop !== undefined ? parseFloat(st.marginTop) : parseFloat(cs.marginTop);

      const curL = (isFinite(rawL) ? rawL : 0) + (isFinite(rawMl) ? rawMl : 0);
      const curT = (isFinite(rawT) ? rawT : 0) + (isFinite(rawMt) ? rawMt : 0);

      // Centro visual exacto en coordenadas del lienzo (1080x1920), inmune a rotación y redondeos
      const cx = (curL + baseW / 2) * oldZ;
      const cy = (curT + baseH / 2) * oldZ;
      zoomAnchors.set(item.selector, { cx, cy, baseW, baseH });
    }
  }

  inpZoom.addEventListener("pointerdown", () => {
    sliderUndoArmed = true;
    captureZoomAnchors();
  });
  inpZoom.addEventListener("focus", () => {
    if (!zoomAnchors) captureZoomAnchors();
  });
  inpZoom.addEventListener("input", () => {
    if (sliderUndoArmed) {
      pushUndo();
      sliderUndoArmed = false;
    }
    if (!zoomAnchors || !zoomAnchors.size) captureZoomAnchors();
    const newZ = Number(inpZoom.value) / 100;
    zoomVal.textContent = inpZoom.value + "%";
    const list = targetList();
    if (!list.length || newZ <= 0) return;
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      const st = entry.style;
      const anchor = zoomAnchors && zoomAnchors.get(item.selector);
      if (anchor) {
        st.left = Math.round(anchor.cx / newZ - anchor.baseW / 2) + "px";
        st.top = Math.round(anchor.cy / newZ - anchor.baseH / 2) + "px";
        st.right = "auto";
        st.bottom = "auto";
        st.marginLeft = "0px";
        st.marginRight = "0px";
        st.marginTop = "0px";
      }
      st.zoom = String(newZ);
    }
    applyOverridesLive(false);
  });
  const clearZoomAnchors = () => {
    sliderUndoArmed = true;
    zoomAnchors = null;
  };
  inpZoom.addEventListener("change", clearZoomAnchors);
  inpZoom.addEventListener("pointerup", clearZoomAnchors);
  inpZoom.addEventListener("blur", clearZoomAnchors);

  function applyRotateDeg(deg, recordUndo = false) {
    const clamped = Math.max(-180, Math.min(180, Math.round(Number(deg) || 0)));
    inpRotate.value = clamped;
    inpRotateNum.value = clamped;
    setStyleProp("rotate", clamped === 0 ? "" : clamped + "deg", recordUndo);
  }

  inpRotate.addEventListener("pointerdown", () => { sliderUndoArmed = true; });
  inpRotate.addEventListener("input", () => {
    if (sliderUndoArmed) { pushUndo(); sliderUndoArmed = false; }
    applyRotateDeg(inpRotate.value, false);
  });
  inpRotate.addEventListener("change", () => { sliderUndoArmed = true; });
  inpRotateNum.addEventListener("change", () => applyRotateDeg(inpRotateNum.value, true));
  btnRotReset.addEventListener("click", () => applyRotateDeg(0, true));
  document.querySelectorAll("[data-rot-delta]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const delta = Number(btn.dataset.rotDelta) || 0;
      const cur = Number(inpRotateNum.value) || 0;
      applyRotateDeg(cur + delta, true);
    });
  });

  btnDetachWord.addEventListener("click", () => {
    if (!selectedInfo || selectedInfo.kind !== "caption-word") return;
    pushUndo();
    const entry = ensureEntry(selectedInfo.selector);
    const currentlyDetached = isEntryDetached(selectedInfo.selector);
    if (currentlyDetached) {
      entry.detached = false;
      delete entry.style.position;
      delete entry.style.left;
      delete entry.style.top;
    } else {
      entry.detached = true;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  function nudgeSelected(dx, dy) {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    const seen = new Set();
    // Si una fila .cap-row se va a mover (directamente o por una palabra vinculada), no mover tambien palabras desvinculadas hijas (evita doble 2x)
    const movingRows = new Set();
    for (const item of list) {
      if (item.kind === "caption-row") movingRows.add(item.selector);
      else if (item.kind === "caption-word" && item.parentSelector && !isEntryDetached(item.selector)) {
        movingRows.add(item.parentSelector);
      }
    }
    for (const item of list) {
      if (item.kind === "caption-word" && isEntryDetached(item.selector) && item.parentSelector && movingRows.has(item.parentSelector)) {
        continue;
      }
      // Si es una palabra de subtitulo NO desvinculada, mover su fila padre; si ya esta desvinculada/editada, moverla sola
      const sel =
        item.kind === "caption-word" && item.parentSelector && !isEntryDetached(item.selector)
          ? item.parentSelector
          : item.selector;
      if (seen.has(sel)) continue;
      seen.add(sel);
      const cs = item.computed || {};
      const entry = ensureEntry(sel);
      const isAbs = cs.position === "absolute" || cs.position === "fixed";
      if (isAbs) {
        const curL = parseInt(entry.style.left || item.rect.left, 10) || 0;
        const curT = parseInt(entry.style.top || item.rect.top, 10) || 0;
        entry.style.left = curL + dx + "px";
        entry.style.top = curT + dy + "px";
        entry.style.right = "auto";
        entry.style.marginLeft = "0px";
        entry.style.marginRight = "0px";
      } else {
        const curL = entry.style.position === "relative" ? (parseInt(entry.style.left, 10) || 0) : 0;
        const curT = entry.style.position === "relative" ? (parseInt(entry.style.top, 10) || 0) : 0;
        entry.style.position = "relative";
        entry.style.left = curL + dx + "px";
        entry.style.top = curT + dy + "px";
      }
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
    announce("Elemento movido");
  }

  document.querySelectorAll("[data-nudge]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [dx, dy] = btn.dataset.nudge.split(",").map(Number);
      nudgeSelected(dx, dy);
    });
  });

  function centerSelected(axis) {
    if (!targetList().length) return;
    postPlayer({ type: "studio:align", axis });
    announce(axis === "h" ? "Centrado horizontalmente" : "Centrado verticalmente");
  }

  btnCenterH.addEventListener("click", () => centerSelected("h"));
  if (btnCenterV) {
    btnCenterV.addEventListener("click", () => centerSelected("v"));
  }

  // Fallback ligero de roving tabindex para toolbars si el navegador no soporta focusgroup nativo
  if (!("focusGroup" in HTMLElement.prototype)) {
    document.querySelectorAll('[role="toolbar"]').forEach((bar) => {
      const items = [...bar.querySelectorAll("button")];
      if (!items.length) return;
      items.forEach((b, i) => (b.tabIndex = i ? -1 : 0));
      bar.addEventListener("focusin", ({ target }) => {
        if (items.includes(target)) items.forEach((b) => (b.tabIndex = b === target ? 0 : -1));
      });
      bar.addEventListener("keydown", (ev) => {
        const idx = items.indexOf(document.activeElement);
        if (idx < 0) return;
        let next = -1;
        if (ev.key === "ArrowRight") next = (idx + 1) % items.length;
        else if (ev.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
        else if (ev.key === "Home") next = 0;
        else if (ev.key === "End") next = items.length - 1;
        if (next >= 0) {
          ev.preventDefault();
          items[next].focus();
        }
      });
    });
  }

  btnToggleHide.addEventListener("click", () => {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      const entry = ensureEntry(item.selector);
      entry.hidden = !entry.hidden;
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  btnResetEl.addEventListener("click", () => {
    const list = targetList();
    if (!list.length) return;
    pushUndo();
    for (const item of list) {
      delete overrides.elements[item.selector];
    }
    postPlayer({ type: "studio:overrides", data: overrides });
    markDirty(true);
  });

  btnSelectParent.addEventListener("click", () => {
    if (!selectedInfo?.parentSelector) return;
    postPlayer({ type: "studio:select-selector", selector: selectedInfo.parentSelector });
  });

  // Topbar controls
  btnSnap.addEventListener("click", () => {
    snapOn = !snapOn;
    btnSnap.setAttribute("aria-pressed", String(snapOn));
    postPlayer({ type: "studio:snap", on: snapOn });
  });

  btnGuides.addEventListener("click", () => {
    guidesOn = !guidesOn;
    btnGuides.setAttribute("aria-pressed", String(guidesOn));
    postPlayer({ type: "studio:guides", on: guidesOn });
  });

  function buildPlayerUrl() {
    const { width, height } = getCanvasSize();
    return `/project/player.html?w=${width}&h=${height}&t=${Date.now()}`;
  }

  function reloadCanvasAtCurrentTime() {
    pendingReloadTime = currentTime;
    iframe.src = buildPlayerUrl();
  }

  btnReload.addEventListener("click", reloadCanvasAtCurrentTime);
  btnSave.addEventListener("click", saveOverrides);
  btnUndo.addEventListener("click", performUndo);
  btnRedo.addEventListener("click", performRedo);

  btnResetAll.addEventListener("click", async () => {
    if (!confirm("¿Restablecer todos los cambios manuales (overrides.json) de este proyecto?")) return;
    pushUndo();
    overrides = { version: 1, elements: {} };
    await saveOverrides();
    reloadCanvasAtCurrentTime();
  });

  projectSelect.addEventListener("change", async () => {
    await fetch("/api/switch-project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: projectSelect.value }),
    });
    selectedInfo = null;
    canvasWidth = null;
    canvasHeight = null;
    populateInspector(null);
    await loadProjectAndOverrides();
    pendingReloadTime = 0;
    iframe.src = buildPlayerUrl();
  });

  if (canvasSizeSelect) {
    canvasSizeSelect.addEventListener("change", () => {
      const v = canvasSizeSelect.value;
      if (v === "project") {
        applyCanvasSize(null, null, true);
      } else if (v === "custom") {
        openExportDialog(true);
      } else {
        const [w, h] = v.split("x").map(Number);
        if (w && h) applyCanvasSize(w, h, true);
      }
    });
  }

  // Transport controls
  btnPlay.addEventListener("click", () => {
    if (isPlaying) {
      postPlayer({ type: "studio:pause" });
    } else {
      const t = Number(scrubber.value);
      currentTime = Number.isFinite(t) ? t : currentTime;
      postPlayer({ type: "studio:play", time: currentTime });
    }
  });

  btnStepBack.addEventListener("click", () => {
    currentTime = Math.max(0, currentTime - 0.1);
    scrubber.value = String(currentTime);
    postPlayer({ type: "studio:seek", time: currentTime });
  });
  btnStepFwd.addEventListener("click", () => {
    currentTime = Math.min(duration, currentTime + 0.1);
    scrubber.value = String(currentTime);
    postPlayer({ type: "studio:seek", time: currentTime });
  });

  btnMute.addEventListener("click", () => {
    isMuted = !isMuted;
    btnMute.setAttribute("aria-pressed", String(isMuted));
    btnMute.textContent = isMuted ? "Silenciado" : "Audio";
    postPlayer({ type: "studio:mute", muted: isMuted });
  });

  const handleScrub = () => {
    const t = Number(scrubber.value);
    if (!Number.isFinite(t)) return;
    currentTime = t;
    timeCur.textContent = fmtTime(currentTime);
    const pct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
    scrubber.style.setProperty("--pct", pct.toFixed(3) + "%");
    if (timelinePlayhead) timelinePlayhead.style.left = pct.toFixed(3) + "%";
    postPlayer({ type: "studio:seek", time: currentTime });
  };
  scrubber.addEventListener("input", handleScrub);
  scrubber.addEventListener("change", handleScrub);

  // Keyboard shortcuts (funciona con foco en el Studio Y reenviado desde el canvas iframe)
  function handleShortcut({ key, code, ctrlKey, metaKey, shiftKey }, fromIframe = false) {
    const tag = document.activeElement?.tagName;
    const inInput = !fromIframe && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");
    const mod = ctrlKey || metaKey;
    const k = (key || "").toLowerCase();

    if (mod && k === "s") {
      saveOverrides();
      return true;
    }
    if (mod && k === "z" && !inInput) {
      if (shiftKey) performRedo();
      else performUndo();
      return true;
    }
    if (mod && k === "y" && !inInput) {
      performRedo();
      return true;
    }
    if (inInput) return false;

    if (key === "Escape") {
      postPlayer({ type: "studio:select-selector", selector: null });
      populateInspector(null, []);
      return true;
    }

    if ((key === "Delete" || key === "Backspace") && targetList().length) {
      deleteSelected();
      return true;
    }

    if (code === "Space") {
      btnPlay.click();
      return true;
    }
    if (selectedInfo && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) {
      const step = shiftKey ? 10 : 1;
      if (key === "ArrowLeft") nudgeSelected(-step, 0);
      if (key === "ArrowRight") nudgeSelected(step, 0);
      if (key === "ArrowUp") nudgeSelected(0, -step);
      if (key === "ArrowDown") nudgeSelected(0, step);
      return true;
    }
    return false;
  }

  window.addEventListener("keydown", (e) => {
    if (handleShortcut(e, false)) e.preventDefault();
  });

  function renderScenesList() {
    if (!projectMeta) return;
    const allGraphics = projectMeta.compositions.filter(
      (c) => !/\bbackdrop-host\b/.test(c.className || "") && c.trackKind !== "background" && c.id !== "captions" && c.trackKind !== "captions"
    );
    // Keep sequential scenes on the timeline strip; omit full-reel persistent overlays (e.g. thread-host / timeline-strip)
    const sequential = allGraphics
      .filter((c) => !/\bthread-host\b/.test(c.className || "") && !(allGraphics.length > 2 && c.duration > duration * 0.72))
      .sort((a, b) => a.start - b.start);

    scenesList.innerHTML = "";
    sceneMarkers.innerHTML = "";

    for (const sc of allGraphics) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "list-item";
      btn.dataset.sceneId = sc.id;
      btn.innerHTML = `
        <div class="list-item-top">
          <span>${sc.id}</span>
          <span>${sc.start.toFixed(1)}s · ${sc.duration.toFixed(1)}s</span>
        </div>
        <div class="list-item-text">${sc.src}</div>
      `;
      btn.addEventListener("click", () => {
        postPlayer({ type: "studio:seek", time: sc.start + 0.25 });
      });
      scenesList.appendChild(btn);
    }

    sequential.forEach((sc, idx) => {
      const pctLeft = (sc.start / duration) * 100;
      const pctWidth = Math.max(0.8, (sc.duration / duration) * 100);
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "scene-tick";
      tick.dataset.sceneId = sc.id;
      tick.style.left = `calc(${pctLeft.toFixed(4)}% + 1px)`;
      tick.style.width = `calc(${pctWidth.toFixed(4)}% - 2px)`;
      const numMatch = sc.id.match(/^s(\d+)(?:-(.*))?$/i);
      const numLabel = numMatch ? numMatch[1] : String(idx + 1).padStart(2, "0");
      const shortName = numMatch && numMatch[2] ? numMatch[2].replace(/-/g, " ") : sc.id;
      const showName = pctWidth >= 8.5;
      tick.innerHTML = showName
        ? `<span class="st-num">${numLabel}</span><span class="st-name">${shortName}</span>`
        : `<span class="st-num">${numLabel}</span>`;
      const endSec = Math.min(duration, sc.start + sc.duration);
      tick.title = `${sc.id} · ${fmtTime(sc.start)} – ${fmtTime(endSec)} (${sc.duration.toFixed(1)}s)`;
      tick.setAttribute("aria-label", `Escena ${numLabel}: ${shortName} (${fmtTime(sc.start)})`);
      tick.addEventListener("click", () => postPlayer({ type: "studio:seek", time: sc.start + 0.1 }));
      sceneMarkers.appendChild(tick);
    });
  }

  function renderCaptionsList(filter = "") {
    const q = filter.trim().toLowerCase();
    captionsListEl.innerHTML = "";
    for (const cap of captionsList) {
      if (q && !cap.text.toLowerCase().includes(q)) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "list-item";
      btn.innerHTML = `
        <div class="list-item-top">
          <span>P${String(cap.index).padStart(2, "0")} · #${cap.id}</span>
          <span>${cap.startTime.toFixed(2)}s</span>
        </div>
        <div class="list-item-text">${cap.text}</div>
      `;
      btn.addEventListener("click", () => {
        postPlayer({ type: "studio:seek", time: cap.startTime + 0.4 });
        setTimeout(() => {
          postPlayer({ type: "studio:select-selector", selector: `#${cap.id} .cap-row` });
        }, 80);
      });
      captionsListEl.appendChild(btn);
    }
  }

  capSearch.addEventListener("input", () => renderCaptionsList(capSearch.value));

  // Mensajes del player iframe
  window.addEventListener("message", (e) => {
    const msg = e.data || {};
    if (msg.type === "player:ready") {
      duration = msg.duration || duration;
      scrubber.max = String(duration);
      timeDur.textContent = fmtTime(duration);
      captionsList = msg.captionsList || [];
      renderCaptionsList(capSearch.value);
      postPlayer({ type: "studio:overrides", data: overrides });
      postPlayer({ type: "studio:guides", on: guidesOn });
      postPlayer({ type: "studio:snap", on: snapOn });
      const curSize = getCanvasSize();
      postPlayer({ type: "studio:resize-stage", width: curSize.width, height: curSize.height });
      if (pendingReloadTime !== null) {
        const t = pendingReloadTime;
        pendingReloadTime = null;
        postPlayer({ type: "studio:seek", time: t });
      }
      fitCanvas();
    } else if (msg.type === "player:time") {
      currentTime = msg.time;
      activeSceneId = msg.activeSceneId;
      timeCur.textContent = fmtTime(currentTime);
      scrubber.value = String(currentTime);
      const pct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
      scrubber.style.setProperty("--pct", pct.toFixed(3) + "%");
      if (timelinePlayhead) timelinePlayhead.style.left = pct.toFixed(3) + "%";
      if (activeSceneId) {
        sceneBadge.textContent = activeSceneId;
        sceneBadge.title = `Escena activa: ${activeSceneId}`;
        scenesList.querySelectorAll(".list-item").forEach((el) => {
          el.classList.toggle("active", el.dataset.sceneId === activeSceneId);
        });
        sceneMarkers.querySelectorAll(".scene-tick").forEach((el) => {
          const on = el.dataset.sceneId === activeSceneId;
          el.classList.toggle("active", on);
          if (on) el.setAttribute("aria-current", "true");
          else el.removeAttribute("aria-current");
        });
      }
      updateContextPill();
      syncLiveState();
    } else if (msg.type === "player:playstate") {
      isPlaying = Boolean(msg.playing);
      btnPlay.textContent = isPlaying ? "❚❚" : "▶";
    } else if (msg.type === "player:layers") {
      layersList = msg.layers || [];
      renderLayersList();
    } else if (msg.type === "player:selected") {
      populateInspector(msg.info, msg.items);
    } else if (msg.type === "player:drag-start") {
      pushUndo();
    } else if (msg.type === "player:drag-patch") {
      const entry = ensureEntry(msg.selector);
      Object.assign(entry.style, msg.style);
      postPlayer({ type: "studio:overrides", data: overrides });
      markDirty(true);
    } else if (msg.type === "player:drag-patch-batch") {
      for (const p of msg.patches || []) {
        const entry = ensureEntry(p.selector);
        for (const [k, v] of Object.entries(p.style || {})) {
          if (v === "" || v === null || v === undefined) delete entry.style[k];
          else entry.style[k] = v;
        }
      }
      postPlayer({ type: "studio:overrides", data: overrides });
      markDirty(true);
    } else if (msg.type === "player:drag-end") {
      if (msg.info) populateInspector(msg.info, msg.items);
      announce("Elemento movido");
    } else if (msg.type === "player:key") {
      handleShortcut(msg, true);
    }
  });

  // Chat IA multi-modelo (IME-safe Enter submit segun Modern Web Guidance)
  function addChatMessage(role, text, isError = false) {
    const div = document.createElement("div");
    div.className = `msg msg-${role}${isError ? " msg-error" : ""}`;
    div.textContent = text;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return div;
  }

  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      chatForm.requestSubmit();
    }
  });

  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    // Guardar overrides antes de que el modelo lea el disco
    if (isDirty) await saveOverrides();

    chatInput.value = "";
    addChatMessage("user", text);
    const pending = addChatMessage("assistant", "Ejecutando agente sobre el proyecto...");
    chatSend.disabled = true;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engine: engineSelect.value,
          model: modelSelect.value,
          message: text,
          context: {
            time: currentTime,
            activeSceneId,
            canvasWidth: getCanvasSize().width,
            canvasHeight: getCanvasSize().height,
            selected: selectedInfo,
          },
        }),
      });
      const data = await res.json();
      pending.textContent = data.ok ? data.reply : "Error: " + (data.error || data.reply || "desconocido");
      if (!data.ok) pending.classList.add("msg-error");

      if (data.ok && data.reload) {
        await loadProjectAndOverrides();
        reloadCanvasAtCurrentTime();
      }
    } catch (err) {
      pending.textContent = "Error de red: " + err.message;
      pending.classList.add("msg-error");
    } finally {
      chatSend.disabled = false;
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }
  });

  btnCopyCtx.addEventListener("click", async () => {
    const curSize = getCanvasSize();
    const ctxText = [
      `Proyecto: ${projectMeta?.slug || "hyperframes"}`,
      `Escena: ${activeSceneId || "desconocida"} · Segundo: ${currentTime.toFixed(2)}s · Lienzo: ${curSize.width}x${curSize.height}`,
      selectedInfo
        ? `Elemento seleccionado: ${selectedInfo.selector} (${selectedInfo.compId}, ${selectedInfo.kind})\nTexto: ${JSON.stringify(selectedInfo.text)}\nRect: ${JSON.stringify(selectedInfo.rect)}`
        : "Elemento seleccionado: ninguno",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(ctxText);
      const old = btnCopyCtx.textContent;
      btnCopyCtx.textContent = "Copiado ✓";
      setTimeout(() => (btnCopyCtx.textContent = old), 1400);
    } catch (_) {}
  });

  function populateModelsForEngine(engineId) {
    const eng = engines.find((e) => e.id === engineId);
    modelSelect.innerHTML = "";
    if (!eng) return;
    for (const m of eng.models) {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.label;
      modelSelect.appendChild(opt);
    }
  }

  engineSelect.addEventListener("change", () => populateModelsForEngine(engineSelect.value));

  // Exportar imagen del fotograma actual (portadas, carruseles, 1:1, OG, 16:9)
  const exportDialog = document.getElementById("export-dialog");
  const exportForm = document.getElementById("export-form");
  const expTimeLabel = document.getElementById("exp-time-label");
  const expWidth = document.getElementById("exp-width");
  const expHeight = document.getElementById("exp-height");
  const expFormat = document.getElementById("exp-format");
  const expFilename = document.getElementById("exp-filename");
  const expResult = document.getElementById("exp-result");
  const expPreview = document.getElementById("exp-preview");
  const expResultPath = document.getElementById("exp-result-path");
  const expResultInfo = document.getElementById("exp-result-info");
  const expDownloadLink = document.getElementById("exp-download-link");
  const expError = document.getElementById("exp-error");
  const expApplyCanvas = document.getElementById("exp-apply-canvas");
  const expCancel = document.getElementById("exp-cancel");
  const expSubmit = document.getElementById("exp-submit");

  function suggestExportName(w, h) {
    const sc = (activeSceneId || "frame").replace(/[^a-zA-Z0-9_-]+/g, "-");
    return `${sc}-${w}x${h}`;
  }

  function openExportDialog(focusDims = false) {
    if (!exportDialog) return;
    if (isPlaying) postPlayer({ type: "studio:pause" });
    const cur = getCanvasSize();
    expTimeLabel.textContent = `${activeSceneId ? activeSceneId + " · " : ""}${currentTime.toFixed(2)}s`;
    expWidth.value = String(cur.width);
    expHeight.value = String(cur.height);
    expFilename.value = suggestExportName(cur.width, cur.height);
    expResult.hidden = true;
    expError.hidden = true;
    expSubmit.disabled = false;
    expSubmit.textContent = "Exportar imagen";
    if (!exportDialog.open) exportDialog.showModal();
    if (focusDims) expWidth.focus();
  }

  if (btnExportImg) {
    btnExportImg.addEventListener("click", () => openExportDialog(false));
  }
  if (expCancel) {
    expCancel.addEventListener("click", () => exportDialog.close("cancel"));
  }
  if (exportDialog) {
    exportDialog.addEventListener("close", () => {
      exportDialog.returnValue = "";
      syncSizeSelectUI();
    });
    // Light-dismiss fallback when closedby="any" is unsupported (Modern Web Guidance)
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = exportDialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      exportDialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
      exportDialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e)) exportDialog.close("dismiss");
      });
    }
  }
  document.querySelectorAll("[data-exp-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [w, h] = btn.dataset.expSize.split("x").map(Number);
      if (!w || !h) return;
      expWidth.value = String(w);
      expHeight.value = String(h);
      expFilename.value = suggestExportName(w, h);
    });
  });
  if (expApplyCanvas) {
    expApplyCanvas.addEventListener("click", () => {
      const w = Number(expWidth.value);
      const h = Number(expHeight.value);
      if (w >= 200 && h >= 200) {
        applyCanvasSize(w, h, true);
        exportDialog.close("apply-canvas");
      }
    });
  }
  if (exportForm) {
    exportForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      expError.hidden = true;
      expResult.hidden = true;
      expSubmit.disabled = true;
      expSubmit.textContent = "Exportando…";
      try {
        if (isDirty) await saveOverrides();
        const w = Number(expWidth.value) || getCanvasSize().width;
        const h = Number(expHeight.value) || getCanvasSize().height;
        const format = expFormat.value || "png";
        const filename = expFilename.value.trim() || suggestExportName(w, h);
        const res = await fetch("/api/export-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            time: currentTime,
            width: w,
            height: h,
            format,
            filename,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "No se pudo exportar la imagen");
        const cacheUrl = `${data.url}?v=${Date.now()}`;
        expPreview.src = cacheUrl;
        expResultPath.textContent = data.relPath || data.file;
        const kb = Math.max(1, Math.round((data.bytes || 0) / 1024));
        expResultInfo.textContent = `${data.width}×${data.height} · ${String(data.format).toUpperCase()} · ${kb} KB${data.note ? " · " + data.note : ""}`;
        expDownloadLink.href = cacheUrl;
        expDownloadLink.download = data.file;
        expResult.hidden = false;
        announce(`Imagen exportada en ${data.relPath || data.file}`);
      } catch (err) {
        expError.textContent = err.message;
        expError.hidden = false;
      } finally {
        expSubmit.disabled = false;
        expSubmit.textContent = "Exportar imagen";
      }
    });
  }

  // Tells the user which files the server changed in the project when it was opened.
  function showHookChanges(meta) {
    const changes = meta.hookChanges || [];
    const dialog = document.getElementById("hook-dialog");
    if (!changes.length || !dialog) return;
    document.getElementById("hook-dialog-project").textContent = meta.slug;
    const list = document.getElementById("hook-dialog-list");
    list.replaceChildren(
      ...changes.map((c) => {
        const li = document.createElement("li");
        const badge = Object.assign(document.createElement("span"), { className: "hd-badge", textContent: c.action });
        badge.dataset.action = c.action;
        const file = Object.assign(document.createElement("code"), { className: "hd-file", textContent: c.file });
        const why = Object.assign(document.createElement("span"), { className: "hd-why", textContent: c.why });
        const text = document.createElement("div");
        text.append(file, why);
        li.append(badge, text);
        return li;
      })
    );
    if (!dialog.open) dialog.showModal();
  }

  async function loadProjectAndOverrides() {
    const [pRes, oRes] = await Promise.all([fetch("/api/project"), fetch("/api/overrides")]);
    projectMeta = await pRes.json();
    overrides = await oRes.json();
    showHookChanges(projectMeta);
    if (!overrides.elements) overrides.elements = {};

    duration = projectMeta.duration || 100;
    scrubber.max = String(duration);
    timeDur.textContent = fmtTime(duration);

    projectSelect.innerHTML = "";
    let matchedProject = false;
    const activeLabel = formatProjectLabel(projectMeta.slug);
    for (const p of projectMeta.projects || []) {
      const opt = document.createElement("option");
      opt.value = p.slug;
      opt.textContent = formatProjectLabel(p.slug);
      opt.title = p.slug;
      if (p.slug === projectMeta.slug || formatProjectLabel(p.slug) === activeLabel) {
        opt.selected = true;
        matchedProject = true;
      }
      projectSelect.appendChild(opt);
    }
    if (!matchedProject && projectMeta.slug) {
      const opt = document.createElement("option");
      opt.value = projectMeta.slug;
      opt.textContent = activeLabel;
      opt.title = projectMeta.dir || projectMeta.slug;
      opt.selected = true;
      projectSelect.prepend(opt);
    }
    projectSelect.title = `Proyecto: ${projectMeta.slug}`;

    renderScenesList();
    syncSizeSelectUI();
    fitCanvas();
    markDirty(false);
  }

  async function init() {
    await loadProjectAndOverrides();
    const mRes = await fetch("/api/models");
    const mData = await mRes.json();
    engines = mData.engines || [];
    engineSelect.innerHTML = "";
    for (const eng of engines) {
      const opt = document.createElement("option");
      opt.value = eng.id;
      opt.textContent = eng.name;
      engineSelect.appendChild(opt);
    }
    if (engines[0]) populateModelsForEngine(engines[0].id);
  }

  init();
})();
