// BravesLab HyperFrames Overrides Applier
// Compatible con BravesLab Studio, hyperframes preview, snapshot y render delivery.
(() => {
  const STYLE_ID = "hf-overrides-style";
  let overrides = null;

  const PROP_MAP = {
    position: "position",
    top: "top",
    left: "left",
    right: "right",
    bottom: "bottom",
    width: "width",
    height: "height",
    marginTop: "margin-top",
    marginLeft: "margin-left",
    marginRight: "margin-right",
    marginBottom: "margin-bottom",
    alignSelf: "align-self",
    justifyContent: "justify-content",
    textAlign: "text-align",
    fontFamily: "font-family",
    fontSize: "font-size",
    fontWeight: "font-weight",
    fontStyle: "font-style",
    color: "color",
    backgroundColor: "background-color",
    borderColor: "border-color",
    letterSpacing: "letter-spacing",
    lineHeight: "line-height",
    display: "display",
    zIndex: "z-index",
    zoom: "zoom",
    rotate: "rotate",
  };

  function buildCss(data) {
    // Unificar contexto de apilamiento entre escenas y subtitulos para que
    // reordenar capas (z-index) permita poner cualquier elemento delante o detras.
    const rules = [
      ".backdrop-host, .hf-layer.backdrop-host { z-index: 0 !important; }",
      ".scene-host, .captions-host, .hf-layer.scene-host, .hf-layer.captions-host { z-index: auto !important; }",
      ".captions-host .cap-row, .hf-layer[data-comp-id=\"captions\"] .cap-row { position: relative; z-index: 50; }",
    ];
    if (!data || !data.elements) return rules.join("\n");
    for (const [selector, cfg] of Object.entries(data.elements)) {
      if (!cfg) continue;
      const decls = [];
      if (cfg.style) {
        for (const [k, v] of Object.entries(cfg.style)) {
          if (v === undefined || v === null || v === "") continue;
          const cssProp = PROP_MAP[k];
          if (!cssProp) continue;
          // rotate SIN !important: asi GSAP puede absorberlo en transform y poner style.rotate="none" sin duplicarlo (90+90=180)
          if (cssProp === "rotate") {
            decls.push(`${cssProp}: ${v};`);
          } else {
            decls.push(`${cssProp}: ${v} !important;`);
          }
        }
      }
      if (cfg.deleted) {
        decls.push("display: none !important;");
      } else if (cfg.hidden) {
        decls.push("visibility: hidden !important;");
      }
      if (decls.length) {
        rules.push(`${selector} { ${decls.join(" ")} }`);
      }
    }
    return rules.join("\n");
  }

  function applyTextOverrides(data) {
    const activeSelectors = new Set();
    if (data && data.elements) {
      for (const [selector, cfg] of Object.entries(data.elements)) {
        if (!cfg || typeof cfg.text !== "string") continue;
        activeSelectors.add(selector);
        try {
          const nodes = document.querySelectorAll(selector);
          for (const el of nodes) {
            if (el.dataset.hfOriginalText === undefined) {
              if (el.children.length === 0) {
                el.dataset.hfOriginalText = el.textContent;
              } else {
                const tn = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
                if (tn) el.dataset.hfOriginalText = tn.textContent;
              }
            }
            el.dataset.hfTextSelector = selector;
            if (el.dataset.hfAppliedText === cfg.text && el.textContent === cfg.text) continue;
            if (el.children.length === 0) {
              el.textContent = cfg.text;
              el.dataset.hfAppliedText = cfg.text;
            } else {
              const textNode = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
              if (textNode) {
                textNode.textContent = cfg.text;
                el.dataset.hfAppliedText = cfg.text;
              }
            }
          }
        } catch (_) {}
      }
    }
    // Restaurar texto original si un override de texto se deshizo (Ctrl+Z / Reset)
    for (const el of document.querySelectorAll("[data-hf-original-text]")) {
      const sel = el.dataset.hfTextSelector;
      if (sel && !activeSelectors.has(sel)) {
        const orig = el.dataset.hfOriginalText;
        if (el.children.length === 0) {
          el.textContent = orig;
        } else {
          const tn = [...el.childNodes].find((n) => n.nodeType === 3);
          if (tn) tn.textContent = orig;
        }
        delete el.dataset.hfAppliedText;
      }
    }
  }

  function applyGsapRotations(data) {
    if (!window.gsap) return;
    const rotated = new Set();
    if (data && data.elements) {
      for (const [selector, cfg] of Object.entries(data.elements)) {
        const rot = cfg?.style?.rotate;
        if (!rot) continue;
        rotated.add(selector);
        try {
          for (const el of document.querySelectorAll(selector)) {
            if (el._gsap) {
              window.gsap.set(el, { rotation: parseFloat(rot) || 0 });
              el.dataset.hfRotatedSel = selector;
            }
          }
        } catch (_) {}
      }
    }
    for (const el of document.querySelectorAll("[data-hf-rotated-sel]")) {
      if (!rotated.has(el.dataset.hfRotatedSel) && el._gsap) {
        window.gsap.set(el, { rotation: 0 });
        delete el.dataset.hfRotatedSel;
      }
    }
  }

  function applyAll(data) {
    overrides = data;
    let styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildCss(data);
    applyTextOverrides(data);
    applyGsapRotations(data);
  }

  window.__HF_APPLY_OVERRIDES__ = applyAll;
  window.__HF_GET_OVERRIDES__ = () => overrides;

  function loadInitial() {
    const urls = ["assets/overrides.json", "/project/assets/overrides.json"];
    for (const base of urls) {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", base, false);
        xhr.send(null);
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          applyAll(JSON.parse(xhr.responseText));
          return;
        }
      } catch (_) {}
    }
    fetch("assets/overrides.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && applyAll(d))
      .catch(() => {});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadInitial);
  } else {
    loadInitial();
  }

  let obsRaf = 0;
  const obs = new MutationObserver(() => {
    if (!overrides) return;
    applyTextOverrides(overrides);
    if (!obsRaf) {
      obsRaf = requestAnimationFrame(() => {
        obsRaf = 0;
        if (overrides) applyGsapRotations(overrides);
      });
    }
  });
  const startObs = () => {
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) startObs();
  else document.addEventListener("DOMContentLoaded", startObs);
})();
