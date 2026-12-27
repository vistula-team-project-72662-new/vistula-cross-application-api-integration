"use strict";

(() => {
  const layout = document.querySelector(".workspace-layout");
  const handle = document.getElementById("sidebar-resizer");
  const frame = document.getElementById("external-manager");
  const zoomOut = document.getElementById("zoom-out");
  const zoomIn = document.getElementById("zoom-in");
  const zoomReset = document.getElementById("zoom-reset");
  const storageKey = "vistula-external-panel.v1";
  let preferences = { width: 420, zoom: 100 };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Number.isFinite(saved?.width)) preferences.width = Math.max(300, Math.min(640, saved.width));
    if (Number.isFinite(saved?.zoom)) preferences.zoom = Math.max(70, Math.min(150, saved.zoom));
  } catch { /* Storage may be unavailable. */ }

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Storage may be unavailable. */ }
  }

  function maximumWidth() {
    return Math.max(300, Math.min(640, Math.floor(layout.clientWidth - 396)));
  }

  function applyWidth() {
    const max = maximumWidth();
    const width = Math.max(300, Math.min(max, preferences.width));
    layout.style.setProperty("--sidebar-width", `${width}px`);
    handle.setAttribute("aria-valuemax", String(max));
    handle.setAttribute("aria-valuenow", String(width));
    handle.setAttribute("aria-valuetext", `${width} pixels`);
  }

  function changeWidth(width) {
    preferences.width = Math.max(300, Math.min(maximumWidth(), Math.round(width)));
    applyWidth();
    save();
  }

  function applyZoom() {
    zoomReset.textContent = `${preferences.zoom}%`;
    zoomOut.disabled = preferences.zoom <= 70;
    zoomIn.disabled = preferences.zoom >= 150;
    frame.contentWindow?.postMessage({ type: "task-manager-zoom", zoom: preferences.zoom }, window.location.origin);
  }

  function changeZoom(zoom) {
    preferences.zoom = Math.max(70, Math.min(150, zoom));
    applyZoom();
    save();
  }

  let drag = null;
  handle.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    drag = { pointerId: event.pointerId, x: event.clientX, width: Number(handle.getAttribute("aria-valuenow")) };
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing-sidebar");
    event.preventDefault();
  });
  handle.addEventListener("pointermove", event => {
    if (drag?.pointerId === event.pointerId) changeWidth(drag.width + drag.x - event.clientX);
  });
  function endDrag(event) {
    if (drag?.pointerId !== event.pointerId) return;
    drag = null;
    document.body.classList.remove("resizing-sidebar");
  }
  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);
  handle.addEventListener("lostpointercapture", endDrag);
  handle.addEventListener("keydown", event => {
    const width = Number(handle.getAttribute("aria-valuenow"));
    const next = { ArrowLeft: width + 20, ArrowRight: width - 20, Home: 300, End: maximumWidth() }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    changeWidth(next);
  });
  zoomOut.addEventListener("click", () => changeZoom(preferences.zoom - 10));
  zoomIn.addEventListener("click", () => changeZoom(preferences.zoom + 10));
  zoomReset.addEventListener("click", () => changeZoom(100));
  frame.addEventListener("load", applyZoom);
  window.addEventListener("resize", applyWidth);
  applyWidth();
  applyZoom();
})();
