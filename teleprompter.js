"use strict";

const $ = (id) => document.getElementById(id);

// ---------- i18n ----------
// Falls back to the key itself if a message is missing.
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

function applyI18n() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-title]")) el.title = t(el.dataset.i18nTitle);
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
}
applyI18n();

const DEFAULTS = {
  text: "",
  speed: 5,
  fontSize: 56,
  width: 80,
  lineHeight: 1.5,
  countdown: 3,
  theme: "dark",
  align: "left",
  openMode: "window",
  mirrorH: false,
  mirrorV: false,
  guide: true,
  camMode: "off",      // off | bg | bubble
  camDim: 55,          // % dimming in background mode
  camMirror: true,
  camBubble: null,     // { left, top, width, height } in px
};

let s = { ...DEFAULTS };

// ---------- Persistence ----------
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.local.set({ settings: s }), 250);
}

// ---------- Editor ----------
const els = {
  script: $("script"),
  speed: $("speed"),
  fontSize: $("fontSize"),
  width: $("width"),
  lineHeight: $("lineHeight"),
  countdown: $("countdown"),
  theme: $("theme"),
  align: $("align"),
  openMode: $("openMode"),
  mirrorH: $("mirrorH"),
  mirrorV: $("mirrorV"),
  guide: $("guide"),
  camMode: $("camMode"),
  camMirror: $("camMirror"),
  camDim: $("camDim"),
};

function renderOutputs() {
  $("speedOut").textContent = s.speed;
  $("fontOut").textContent = s.fontSize + "px";
  $("widthOut").textContent = s.width + "%";
  $("lineOut").textContent = Number(s.lineHeight).toFixed(1);
  $("speedLabel").textContent = s.speed;
  $("widthLabel").textContent = s.width + "%";
  $("dimOut").textContent = s.camDim + "%";
  for (const el of document.querySelectorAll("[data-cam]")) {
    el.classList.toggle("hidden", el.dataset.cam !== s.camMode);
  }

  const words = (s.text.match(/\S+/g) || []).length;
  const mins = words / 150; // average speech ~150 words/min
  const m = Math.floor(mins);
  const sec = Math.round((mins - m) * 60);
  const time = `${m}:${String(sec).padStart(2, "0")}`;
  $("stats").textContent = !words ? ""
    : words === 1 ? t("statsWordOne", [time])
    : t("statsWords", [String(words), time]);
}

function fillEditor() {
  els.script.value = s.text;
  for (const k of ["speed", "fontSize", "width", "lineHeight", "countdown", "theme", "align", "openMode", "camMode", "camDim"]) {
    els[k].value = s[k];
  }
  for (const k of ["mirrorH", "mirrorV", "guide", "camMirror"]) els[k].checked = s[k];
  renderOutputs();
}

els.script.addEventListener("input", () => { s.text = els.script.value; renderOutputs(); save(); });

for (const k of ["speed", "fontSize", "width", "lineHeight", "countdown", "camDim"]) {
  els[k].addEventListener("input", () => { s[k] = Number(els[k].value); renderOutputs(); save(); });
}
for (const k of ["theme", "align", "camMode"]) {
  els[k].addEventListener("change", () => { s[k] = els[k].value; renderOutputs(); save(); });
}
els.openMode.addEventListener("change", () => {
  s.openMode = els.openMode.value;
  chrome.storage.local.set({ openMode: s.openMode });
  save();
});
for (const k of ["mirrorH", "mirrorV", "guide", "camMirror"]) {
  els[k].addEventListener("change", () => { s[k] = els[k].checked; save(); });
}

$("start").addEventListener("click", openPrompter);

// ---------- Prompter ----------
const prompter = $("prompter");
const viewport = $("viewport");
const content = $("content");
const controls = $("controls");
const btnPlay = $("btnPlay");

let pos = 0;          // px scrolled
let playing = false;
let lastTs = 0;
let rafId = 0;
let countdownTimer = 0;
let inPrompter = false;

const GUIDE_RATIO = 0.35; // guide line position (from the top)

function pxPerSecond() {
  // speed proportional to line size, so it stays consistent when the font changes
  return (s.speed * s.fontSize * s.lineHeight) / 15;
}

function maxPos() {
  return Math.max(0, content.offsetHeight - viewport.clientHeight);
}

function applyStyle() {
  for (const c of [...prompter.classList]) if (c.startsWith("theme-")) prompter.classList.remove(c);
  prompter.classList.add("theme-" + s.theme);
  prompter.classList.toggle("cam-bg", s.camMode === "bg" && !!camStream);
  $("camShade").style.opacity = s.camDim / 100;
  content.style.fontSize = s.fontSize + "px";
  content.style.lineHeight = s.lineHeight;
  content.style.width = s.width + "%";
  content.style.textAlign = s.align;
  const vh = viewport.clientHeight || window.innerHeight;
  content.style.paddingTop = vh * GUIDE_RATIO + "px";
  content.style.paddingBottom = vh * (1 - GUIDE_RATIO) + "px";
  viewport.style.transform =
    `scale(${s.mirrorH ? -1 : 1}, ${s.mirrorV ? -1 : 1})`;
  $("guideLine").classList.toggle("hidden", !s.guide);
  const ratio = s.mirrorV ? 1 - GUIDE_RATIO : GUIDE_RATIO;
  $("guideLine").style.top = viewport.offsetTop + vh * ratio + "px";
  $("speedLabel").textContent = s.speed;
}

function render() {
  pos = Math.min(Math.max(0, pos), maxPos());
  content.style.transform = `translateY(${-pos}px)`;
  const m = maxPos();
  $("progressBar").style.width = (m ? (pos / m) * 100 : 0) + "%";
}

function tick(ts) {
  if (!playing) return;
  const dt = lastTs ? (ts - lastTs) / 1000 : 0;
  lastTs = ts;
  pos += pxPerSecond() * Math.min(dt, 0.1);
  render();
  if (pos >= maxPos()) { pause(); return; }
  rafId = requestAnimationFrame(tick);
}

function play() {
  if (playing || countdownTimer) return;
  if (pos >= maxPos()) pos = 0;
  const n = s.countdown;
  if (n > 0) runCountdown(n, startScroll);
  else startScroll();
}

function startScroll() {
  playing = true;
  lastTs = 0;
  btnPlay.textContent = "❚❚";
  rafId = requestAnimationFrame(tick);
  scheduleIdle();
}

function pause() {
  playing = false;
  cancelAnimationFrame(rafId);
  cancelCountdown();
  btnPlay.textContent = "▶";
  showControls();
}

function toggle() { (playing || countdownTimer) ? pause() : play(); }

function runCountdown(n, done) {
  const ov = $("countdownOverlay");
  ov.classList.remove("hidden");
  ov.textContent = n;
  btnPlay.textContent = "❚❚";
  countdownTimer = setInterval(() => {
    n--;
    if (n <= 0) {
      cancelCountdown();
      done();
    } else {
      ov.textContent = n;
    }
  }, 1000);
}

function cancelCountdown() {
  clearInterval(countdownTimer);
  countdownTimer = 0;
  $("countdownOverlay").classList.add("hidden");
}

function reset() {
  pause();
  pos = 0;
  render();
}

function changeSpeed(d) {
  s.speed = Math.min(20, Math.max(1, s.speed + d));
  els.speed.value = s.speed;
  renderOutputs();
  save();
}

function changeFont(d) {
  const ratio = maxPos() ? pos / maxPos() : 0;
  s.fontSize = Math.min(140, Math.max(24, s.fontSize + d));
  els.fontSize.value = s.fontSize;
  renderOutputs();
  applyStyle();
  pos = ratio * maxPos();
  render();
  save();
}

function changeWidth(d) {
  const ratio = maxPos() ? pos / maxPos() : 0;
  s.width = Math.min(100, Math.max(30, s.width + d));
  els.width.value = s.width;
  renderOutputs();
  applyStyle();
  pos = ratio * maxPos();
  render();
  save();
}

function changeDim(d) {
  s.camDim = (s.camDim + d + 100) % 100;
  if (s.camDim > 90) s.camDim = 0;
  els.camDim.value = s.camDim;
  renderOutputs();
  applyStyle();
  save();
  if (s.camMode === "bg") toast(t("toastDim", [String(s.camDim)]), 1200);
}

function toggleMirror() {
  s.mirrorH = !s.mirrorH;
  els.mirrorH.checked = s.mirrorH;
  applyStyle();
  save();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}

function openPrompter() {
  if (!s.text.trim()) {
    els.script.focus();
    els.script.placeholder = t("scriptPlaceholderEmpty");
    return;
  }
  content.textContent = s.text;
  $("editor").classList.add("hidden");
  prompter.classList.remove("hidden");
  inPrompter = true;
  applyStyle();
  pos = 0;
  render();
  showControls();
  els.script.blur();
  applyCamera();
}

function closePrompter() {
  pause();
  if (document.fullscreenElement) document.exitFullscreen();
  prompter.classList.add("hidden");
  $("editor").classList.remove("hidden");
  inPrompter = false;
  stopCamera();
  fillEditor();
}

// Control bar that hides while reading
let idleTimer;
function showControls() {
  controls.classList.remove("idle");
  prompter.classList.remove("idle-cursor");
  scheduleIdle();
}
function scheduleIdle() {
  clearTimeout(idleTimer);
  if (!playing) return;
  idleTimer = setTimeout(() => {
    if (playing && !controls.matches(":hover")) {
      controls.classList.add("idle");
      prompter.classList.add("idle-cursor");
    }
  }, 2500);
}
prompter.addEventListener("mousemove", showControls);

// Buttons
btnPlay.addEventListener("click", toggle);
$("btnBack").addEventListener("click", closePrompter);
$("btnReset").addEventListener("click", reset);
$("btnSlower").addEventListener("click", () => changeSpeed(-1));
$("btnFaster").addEventListener("click", () => changeSpeed(1));
$("btnSmaller").addEventListener("click", () => changeFont(-4));
$("btnBigger").addEventListener("click", () => changeFont(4));
$("btnMirror").addEventListener("click", toggleMirror);
$("btnNarrower").addEventListener("click", () => changeWidth(-5));
$("btnWider").addEventListener("click", () => changeWidth(5));
$("btnFull").addEventListener("click", toggleFullscreen);

// Click on text = play/pause
viewport.addEventListener("click", toggle);

// Mouse wheel = manual scrolling
prompter.addEventListener("wheel", (e) => {
  e.preventDefault();
  pos += (s.mirrorV ? -1 : 1) * e.deltaY;
  render();
}, { passive: false });

// Keyboard
document.addEventListener("keydown", (e) => {
  if (!inPrompter) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); openPrompter(); }
    return;
  }
  // prevent Space/Enter from also "clicking" the focused button
  if (document.activeElement && document.activeElement.tagName === "BUTTON") document.activeElement.blur();
  const page = viewport.clientHeight * 0.6;
  switch (e.key) {
    case " ": case "k": e.preventDefault(); toggle(); break;
    case "ArrowUp": e.preventDefault(); changeSpeed(1); break;
    case "ArrowDown": e.preventDefault(); changeSpeed(-1); break;
    case "+": case "=": changeFont(4); break;
    case "-": case "_": changeFont(-4); break;
    case "PageDown": case "ArrowRight": e.preventDefault(); pos += page; render(); break;
    case "PageUp": case "ArrowLeft": e.preventDefault(); pos -= page; render(); break;
    case "Home": case "r": case "R": reset(); break;
    case "m": case "M": toggleMirror(); break;
    case "c": case "C": cycleCamera(); break;
    case "[": changeWidth(-5); break;
    case "]": changeWidth(5); break;
    case "d": case "D": changeDim(15); break;
    case "f": case "F": toggleFullscreen(); break;
    case "Escape": if (!document.fullscreenElement) closePrompter(); break;
    default: return;
  }
  showControls();
});

function relayout() {
  const ratio = maxPos() ? pos / maxPos() : 0;
  applyStyle();
  pos = ratio * maxPos();
  render();
}

window.addEventListener("resize", () => {
  if (!inPrompter) return;
  relayout();
  placeBubble();
});

// ---------- Camera ----------
const camBg = $("camBg");
const camBubble = $("camBubble");
const camBubbleVideo = $("camBubbleVideo");
const btnCam = $("btnCam");
let camStream = null;
let camStarting = null;

const CAM_LABELS = { off: t("camStatusOff"), bg: t("camStatusBg"), bubble: t("camStatusBubble") };

function toast(msg, ms = 4000, isError = false) {
  const el = $("toast");
  el.classList.toggle("error", isError);
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.add("hidden"), ms);
}

async function startCamera() {
  if (camStream) return true;
  if (!camStarting) {
    camStarting = navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((st) => { camStream = st; camBg.srcObject = st; camBubbleVideo.srcObject = st; return true; })
      .catch((err) => {
        const msg = err && err.name === "NotAllowedError"
          ? t("errCamDenied")
          : err && err.name === "NotFoundError"
            ? t("errCamNotFound")
            : t("errCamGeneric", [String(err && err.message || err)]);
        toast(msg, 6000, true);
        return false;
      })
      .finally(() => { camStarting = null; });
  }
  return camStarting;
}

function stopCamera() {
  if (camStream) camStream.getTracks().forEach((t) => t.stop());
  camStream = null;
  camBg.srcObject = null;
  camBubbleVideo.srcObject = null;
  camBg.classList.add("hidden");
  $("camShade").classList.add("hidden");
  camBubble.classList.add("hidden");
  prompter.classList.remove("cam-bg");
}

async function applyCamera() {
  btnCam.classList.toggle("on", s.camMode !== "off");
  btnCam.title = CAM_LABELS[s.camMode] + " (C)";

  if (!inPrompter || s.camMode === "off") {
    stopCamera();
    relayout();
    return;
  }
  const ok = await startCamera();
  if (!ok || !inPrompter) {
    if (!ok) { s.camMode = "off"; els.camMode.value = "off"; btnCam.classList.remove("on"); save(); }
    stopCamera();
    relayout();
    return;
  }
  const bubble = s.camMode === "bubble";
  for (const v of [camBg, camBubbleVideo]) v.classList.toggle("mirrored", s.camMirror);
  camBg.classList.toggle("hidden", bubble);
  $("camShade").classList.toggle("hidden", s.camMode !== "bg");
  camBubble.classList.toggle("hidden", !bubble);
  if (bubble) placeBubble();
  relayout();
  toast(CAM_LABELS[s.camMode], 1200);
}

function cycleCamera() {
  const order = ["off", "bg", "bubble"];
  s.camMode = order[(order.indexOf(s.camMode) + 1) % order.length];
  els.camMode.value = s.camMode;
  save();
  applyCamera();
}

btnCam.addEventListener("click", cycleCamera);

// Bubble: position/size, dragging and resizing
function placeBubble() {
  const W = prompter.clientWidth, H = prompter.clientHeight;
  const b = s.camBubble || { width: 240, height: 180, left: W - 240 - 20, top: 20 };
  const width = Math.min(Math.max(120, b.width), W);
  const height = Math.min(Math.max(90, b.height), H);
  camBubble.style.width = width + "px";
  camBubble.style.height = height + "px";
  camBubble.style.left = Math.min(Math.max(0, b.left), W - width) + "px";
  camBubble.style.top = Math.min(Math.max(0, b.top), H - height) + "px";
}

function saveBubble() {
  s.camBubble = {
    left: camBubble.offsetLeft, top: camBubble.offsetTop,
    width: camBubble.offsetWidth, height: camBubble.offsetHeight,
  };
  save();
}

let drag = null;
camBubble.addEventListener("pointerdown", (e) => {
  const r = camBubble.getBoundingClientRect();
  // the bottom-right corner is reserved for native resizing (resize: both)
  if (e.clientX > r.right - 18 && e.clientY > r.bottom - 18) return;
  e.preventDefault();
  drag = { dx: e.clientX - camBubble.offsetLeft, dy: e.clientY - camBubble.offsetTop };
  camBubble.setPointerCapture(e.pointerId);
  camBubble.classList.add("dragging");
});
camBubble.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const W = prompter.clientWidth, H = prompter.clientHeight;
  camBubble.style.left = Math.min(Math.max(0, e.clientX - drag.dx), W - camBubble.offsetWidth) + "px";
  camBubble.style.top = Math.min(Math.max(0, e.clientY - drag.dy), H - camBubble.offsetHeight) + "px";
});
const endDrag = () => {
  if (!drag) return;
  drag = null;
  camBubble.classList.remove("dragging");
  saveBubble();
};
camBubble.addEventListener("pointerup", endDrag);
camBubble.addEventListener("pointercancel", endDrag);
camBubble.addEventListener("click", (e) => e.stopPropagation());

new ResizeObserver(() => {
  if (inPrompter && !camBubble.classList.contains("hidden")) saveBubble();
}).observe(camBubble);

// ---------- Startup ----------
chrome.storage.local.get(["settings", "openMode"]).then(({ settings, openMode }) => {
  s = { ...DEFAULTS, ...(settings || {}) };
  if (openMode) s.openMode = openMode;
  if (!["off", "bg", "bubble"].includes(s.camMode)) s.camMode = "off";
  fillEditor();
  els.script.focus();
});
