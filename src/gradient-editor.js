/* Interactive Gradient Wallpaper Designer (Zen-style Mesh / Linear / Radial Editor) */
const GRADIENT_PRESETS = [
  {
    name: "Zen Aurora",
    type: "mesh", angle: 135, brightness: 100, softness: 58, base: "#091124",
    points: [
      { x: 14, y: 20, color: "#2563eb" },
      { x: 86, y: 78, color: "#be185d" },
      { x: 52, y: 45, color: "#4f46e5" },
    ],
  },
  {
    name: "Midnight Cobalt",
    type: "mesh", angle: 140, brightness: 95, softness: 62, base: "#050b18",
    points: [
      { x: 18, y: 80, color: "#0284c7" },
      { x: 82, y: 18, color: "#1d4ed8" },
      { x: 58, y: 65, color: "#6d28d9" },
    ],
  },
  {
    name: "Sunset Peach",
    type: "linear", angle: 135, brightness: 100, softness: 60, base: "#1c0e14",
    points: [
      { x: 12, y: 24, color: "#f97316" },
      { x: 50, y: 50, color: "#ec4899" },
      { x: 88, y: 76, color: "#4c1d95" },
    ],
  },
  {
    name: "Forest Mint",
    type: "mesh", angle: 125, brightness: 95, softness: 60, base: "#051512",
    points: [
      { x: 15, y: 22, color: "#059669" },
      { x: 82, y: 75, color: "#0e7490" },
      { x: 50, y: 85, color: "#15803d" },
    ],
  },
  {
    name: "Neon Cyber",
    type: "linear", angle: 45, brightness: 95, softness: 55, base: "#0a0714",
    points: [
      { x: 10, y: 80, color: "#06b6d4" },
      { x: 50, y: 45, color: "#8b5cf6" },
      { x: 90, y: 15, color: "#f43f5e" },
    ],
  },
  {
    name: "Soft Rose",
    type: "radial", angle: 180, brightness: 100, softness: 65, base: "#1b1019",
    points: [
      { x: 30, y: 28, color: "#fb7185" },
      { x: 75, y: 70, color: "#9333ea" },
      { x: 55, y: 40, color: "#1e1b4b" },
    ],
  },
];

let gradDraft = null;
let gradSelected = 0;

function ensureGradDraft() {
  const sp = s?.spaces?.[s?.space] || {};
  if (!gradDraft || gradDraft._space !== s?.space) {
    const src = sp.gradient || GRADIENT_PRESETS[0];
    gradDraft = {
      _space: s?.space,
      type: src.type || "mesh",
      angle: src.angle ?? 135,
      brightness: src.brightness ?? 100,
      softness: src.softness ?? 58,
      base: src.base || "#091124",
      points: (src.points || GRADIENT_PRESETS[0].points).map((pt) => ({ ...pt })),
    };
    gradSelected = 0;
  }
  return gradDraft;
}

function applyGradLive(g) {
  const css = buildGradientCss(g);
  if (!css) return;
  const appBg = $("appBg");
  if (appBg) {
    appBg.style.backgroundImage = css.image;
    appBg.style.backgroundColor = css.color;
    appBg.style.filter = `blur(var(--blur, 0px)) brightness(${Math.round(css.brightness * ((100 - (p?.dim || 0)) / 100))}%)`;
  }
  const canvas = $("gradCanvas");
  if (canvas) {
    canvas.style.backgroundImage = css.image;
    canvas.style.backgroundColor = css.color;
    canvas.style.filter = `brightness(${css.brightness}%)`;
  }
  document.body.classList.add("hasWall");
}

function saveGradDraft() {
  const g = ensureGradDraft();
  const payload = {
    type: g.type,
    angle: g.angle,
    brightness: g.brightness,
    softness: g.softness,
    base: g.base,
    points: g.points.map(({ x, y, color }) => ({ x, y, color })),
  };
  cmd("setGradient", payload);
}

function renderGradientEditor() {
  const g = ensureGradDraft();
  if (gradSelected >= g.points.length) gradSelected = 0;
  const sel = g.points[gradSelected] || g.points[0];
  const css = buildGradientCss(g);
  return (
    '<div class="gradStudio">' +
    '<div class="gradPresets">' +
    GRADIENT_PRESETS.map((pr, i) => {
      const pc = buildGradientCss(pr);
      return `<button type="button" class="gradPreset" data-grad-preset="${i}" title="${esc(pr.name)}" style="background-color:${pc.color};background-image:${pc.image}"><span>${esc(pr.name)}</span></button>`;
    }).join("") +
    '</div>' +
    `<div class="gradCanvasWrap"><div id="gradCanvas" class="gradCanvas" style="background-color:${css.color};background-image:${css.image};filter:brightness(${css.brightness}%)" title="Перетаскивайте точки · двойной клик добавит точку">` +
    (g.type === "linear"
      ? `<div class="gradLine" style="transform:rotate(${g.angle - 90}deg)"></div>`
      : "") +
    g.points.map((pt, i) =>
      `<button type="button" class="gradDot${i === gradSelected ? " on" : ""}" data-grad-dot="${i}" style="left:${pt.x}%;top:${pt.y}%;background:${pt.color}" aria-label="Точка ${i + 1}"></button>`
    ).join("") +
    '</div></div>' +
    '<div class="gradControls">' +
    '<div class="gradRow">' +
    '<div class="gradModes">' +
    [["mesh", "Точки (Mesh)"], ["linear", "Линии (Linear)"], ["radial", "Круг (Radial)"]].map(([id, lbl]) =>
      `<button type="button" class="${g.type === id ? "on" : ""}" data-grad-type="${id}">${lbl}</button>`
    ).join("") +
    '</div>' +
    '<div class="gradPointActions">' +
    `<input type="color" id="gradPointColor" value="${esc(sel.color)}" title="Цвет выбранной точки">` +
    `<input type="color" id="gradBaseColor" value="${esc(g.base)}" title="Базовый цвет фона">` +
    '<button type="button" class="btn" id="gradAddPt" title="Добавить точку">+ Точка</button>' +
    `<button type="button" class="btn" id="gradDelPt"${g.points.length <= 2 ? " disabled" : ""} title="Удалить точку">−</button>` +
    '</div></div>' +
    `<label class="row"><span>Угол линий, °</span><input type="range" id="gradAngle" min="0" max="360" value="${g.angle}" style="--fill:${Math.round((g.angle / 360) * 100)}%"><output class="rangeValue">${g.angle}°</output></label>` +
    `<label class="row"><span>Яркость градиента, %</span><input type="range" id="gradBright" min="20" max="160" value="${g.brightness}" style="--fill:${Math.round(((g.brightness - 20) / 140) * 100)}%"><output class="rangeValue">${g.brightness}%</output></label>` +
    `<label class="row"><span>Мягкость свечения, %</span><input type="range" id="gradSoft" min="20" max="95" value="${g.softness}" style="--fill:${Math.round(((g.softness - 20) / 75) * 100)}%"><output class="rangeValue">${g.softness}%</output></label>` +
    '</div></div>'
  );
}

function initGradientEditor() {
  const canvas = $("gradCanvas");
  if (!canvas) return;
  const g = ensureGradDraft();

  let draggingIdx = -1;
  canvas.addEventListener("keydown",event=>{
    const dot=event.target.closest("[data-grad-dot]");
    if (!dot || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    gradSelected=Number(dot.dataset.gradDot);
    const pt=g.points[gradSelected];
    const axis=["ArrowLeft","ArrowRight"].includes(event.key) ? "x" : "y";
    const step=(event.shiftKey ? 5 : 1)*(["ArrowLeft","ArrowUp"].includes(event.key)?-1:1);
    pt[axis]=Math.min(100,Math.max(0,pt[axis]+step));
    dot.style.left=pt.x+"%";
    dot.style.top=pt.y+"%";
    applyGradLive(g);
  });
  canvas.addEventListener("keyup",event=>{
    if(event.key.startsWith("Arrow") && event.target.closest("[data-grad-dot]")) saveGradDraft();
  });
  const movePoint = (clientX, clientY) => {
    if (draggingIdx < 0) return;
    const r = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, Math.round(((clientX - r.left) / r.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((clientY - r.top) / r.height) * 100)));
    g.points[draggingIdx].x = x;
    g.points[draggingIdx].y = y;
    const dot = canvas.querySelector(`[data-grad-dot="${draggingIdx}"]`);
    if (dot) {
      dot.style.left = x + "%";
      dot.style.top = y + "%";
    }
    applyGradLive(g);
  };

  canvas.addEventListener("pointerdown", (e) => {
    const dot = e.target.closest("[data-grad-dot]");
    if (!dot) return;
    e.preventDefault();
    draggingIdx = Number(dot.dataset.gradDot);
    gradSelected = draggingIdx;
    canvas.querySelectorAll(".gradDot").forEach((d, i) => d.classList.toggle("on", i === gradSelected));
    const cp = $("gradPointColor");
    if (cp) cp.value = g.points[gradSelected].color;
    dot.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (draggingIdx >= 0) movePoint(e.clientX, e.clientY);
  });
  const endDrag = () => {
    if (draggingIdx >= 0) {
      draggingIdx = -1;
      saveGradDraft();
    }
  };
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(event,endDrag);
  canvas.addEventListener("dblclick", (e) => {
    if (e.target.closest("[data-grad-dot]")) return;
    if (g.points.length >= 6) return;
    const r = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
    g.points.push({ x, y, color: "#38bdf8" });
    gradSelected = g.points.length - 1;
    saveGradDraft();
  });

  const studio = canvas.closest(".gradStudio");
  studio?.querySelectorAll("[data-grad-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pr = GRADIENT_PRESETS[Number(btn.dataset.gradPreset)];
      if (!pr) return;
      gradDraft = {
        _space: s?.space,
        type: pr.type, angle: pr.angle, brightness: pr.brightness, softness: pr.softness, base: pr.base,
        points: pr.points.map((pt) => ({ ...pt })),
      };
      gradSelected = 0;
      applyGradLive(gradDraft);
      saveGradDraft();
    });
  });
  studio?.querySelectorAll("[data-grad-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      g.type = btn.dataset.gradType;
      applyGradLive(g);
      saveGradDraft();
    });
  });
  $("gradAddPt")?.addEventListener("click", () => {
    if (g.points.length >= 6) return;
    const colors = ["#38bdf8", "#a855f7", "#f43f5e", "#10b981", "#fbbf24", "#fb923c"];
    g.points.push({ x: 30 + (g.points.length * 13) % 50, y: 25 + (g.points.length * 17) % 50, color: colors[g.points.length % colors.length] });
    gradSelected = g.points.length - 1;
    saveGradDraft();
  });
  $("gradDelPt")?.addEventListener("click", () => {
    if (g.points.length <= 2) return;
    g.points.splice(gradSelected, 1);
    gradSelected = Math.max(0, gradSelected - 1);
    saveGradDraft();
  });
  $("gradPointColor")?.addEventListener("input", (e) => {
    g.points[gradSelected].color = e.target.value;
    const dot = canvas.querySelector(`[data-grad-dot="${gradSelected}"]`);
    if (dot) dot.style.background = e.target.value;
    applyGradLive(g);
  });
  $("gradPointColor")?.addEventListener("change", saveGradDraft);
  $("gradBaseColor")?.addEventListener("input", (e) => { g.base = e.target.value; applyGradLive(g); });
  $("gradBaseColor")?.addEventListener("change", saveGradDraft);
  $("gradAngle")?.addEventListener("input", (e) => {
    g.angle = Number(e.target.value);
    const out = e.target.nextElementSibling;
    if (out) out.value = g.angle + "°";
    const line = canvas.querySelector(".gradLine");
    if (line) line.style.transform = `rotate(${g.angle - 90}deg)`;
    applyGradLive(g);
  });
  $("gradAngle")?.addEventListener("change", saveGradDraft);
  $("gradBright")?.addEventListener("input", (e) => {
    g.brightness = Number(e.target.value);
    const out = e.target.nextElementSibling;
    if (out) out.value = g.brightness + "%";
    applyGradLive(g);
  });
  $("gradBright")?.addEventListener("change", saveGradDraft);
  $("gradSoft")?.addEventListener("input", (e) => {
    g.softness = Number(e.target.value);
    const out = e.target.nextElementSibling;
    if (out) out.value = g.softness + "%";
    applyGradLive(g);
  });
  $("gradSoft")?.addEventListener("change", saveGradDraft);
}
