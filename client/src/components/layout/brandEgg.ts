/**
 * Пасхалка кнопки с инициалами в шапке. Никаких подсказок: 1–4 нажатия работают как обычно (наверх страницы),
 * на 5-м быстром нажатии подряд (между нажатиями не больше GAP мс) играет одна из трёх анимаций без текста,
 * выбранная случайно (та же два раза подряд не выпадает). Потом счёт начинается заново.
 * Слой .egg-layer поверх страницы, клики сквозь него проходят, после анимации он удаляется. Стили в styles/signature.css.
 * Только DOM + Web Animations (style через CSSOM, без атрибута style — CSP не мешает).
 */

const GAP = 650;
const NEED = 5;
const SVG_NS = "http://www.w3.org/2000/svg";

let count = 0;
let last = 0;
let playing = false;
let lastEffect = -1;

const EFFECTS = [goldenSpiral, burst, blueprint];

/** Вызывать на каждое нажатие кнопки с инициалами */
export function brandClick(brand: HTMLElement) {
  const now = performance.now();
  count = now - last <= GAP ? count + 1 : 1;
  last = now;
  if (count < NEED || playing) return;
  count = 0;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let n = Math.floor(Math.random() * EFFECTS.length);
  if (n === lastEffect) n = (n + 1 + Math.floor(Math.random() * (EFFECTS.length - 1))) % EFFECTS.length;
  lastEffect = n;
  const circle = brand.querySelector<HTMLElement>(":scope > span:first-child") ?? brand;
  playing = true;
  const layer = document.createElement("div");
  layer.className = "egg-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  // Страховка: в скрытой вкладке анимации стоят на паузе, слой не должен остаться навсегда
  let guard = 0;
  const done = () => {
    window.clearTimeout(guard);
    layer.remove();
    playing = false;
  };
  guard = window.setTimeout(done, 8000);
  try {
    EFFECTS[n](layer, circle).then(done, done);
  } catch {
    done();
  }
}

// ---------- общее ----------

type Pt = { x: number; y: number };

const center = (el: Element): Pt & { r: number } => {
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.max(b.width, b.height) / 2 };
};

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const makeSvg = (layer: HTMLElement) => {
  const svg = svgEl("svg", { viewBox: `0 0 ${innerWidth} ${innerHeight}`, fill: "none" });
  layer.appendChild(svg);
  return svg;
};

/** Линия рисуется «пером»: pathLength=1, штрих сдвигается с 1 до 0 */
const draw = (el: SVGGeometryElement, delay: number, duration: number, easing = "cubic-bezier(.45,0,.2,1)") => {
  el.setAttribute("pathLength", "1");
  el.style.strokeDasharray = "1";
  el.style.strokeDashoffset = "1";
  return el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay, duration, easing, fill: "forwards" });
};

const fadeOut = (el: Element, delay: number, duration: number) =>
  el.animate([{ opacity: 1 }, { opacity: 0 }], { delay, duration, easing: "ease-in-out", fill: "forwards" }).finished;

const ADD: KeyframeAnimationOptions = { composite: "add" };

/**
 * Кружок с инициалами подбрасывается, как монетка: подлетает и приближается, крутится в 3D вокруг своей оси
 * (Y — как волчок-монетка на ребре, X — как подброшенная), падает обратно и чуть подскакивает.
 * Добавочная анимация (composite add) и целое число оборотов — в конце ровно исходное положение.
 */
function coinToss(circle: HTMLElement, axis: "X" | "Y", turns: number, duration: number) {
  const brand = circle.parentElement;
  brand?.classList.add("egg-coin");
  const deg = turns * 360;
  const at = (y: number, s: number, r: number) => `translateY(${y}px) scale(${s}) rotate${axis}(${r}deg)`;
  const a = circle.animate(
    [
      { transform: at(0, 1, 0), easing: "cubic-bezier(.2,.7,.4,1)" },
      { transform: at(-6, 1.45, deg * 0.55), offset: 0.42, easing: "cubic-bezier(.6,0,.8,.5)" },
      { transform: at(0, 1, deg), offset: 0.82, easing: "ease-out" },
      { transform: at(-2, 1.06, deg), offset: 0.9, easing: "ease-in" },
      { transform: at(0, 1, deg) },
    ],
    { ...ADD, duration },
  );
  const clean = () => brand?.classList.remove("egg-coin");
  a.onfinish = a.oncancel = clean;
}

// ---------- 1. золотая спираль ----------

/** Построение золотого сечения из кружка: квадраты Фибоначчи, в каждом четверть окружности, кружок делает оборот */
function goldenSpiral(layer: HTMLElement, circle: HTMLElement) {
  const c = center(circle);
  const svg = makeSvg(layer);
  const u = Math.max(14, c.r * 0.95);

  // Геометрия в единицах u: S1 = [0,1]², дальше квадраты справа, снизу, слева, сверху по кругу
  type Sq = { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number; s: number; a: Pt; b: Pt };
  const box = { x0: 0, y0: 0, x1: 1, y1: 1 };
  const squares: Sq[] = [{ ...box, cx: 1, cy: 1, s: 1, a: { x: 0, y: 1 }, b: { x: 1, y: 0 } }];
  const count = innerWidth < 700 ? 9 : 10;
  for (let i = 1; i < count; i++) {
    const dir = (i - 1) % 4;
    const { x0, y0, x1, y1 } = box;
    let q: Sq;
    if (dir === 0) {
      const s = y1 - y0;
      q = { x0: x1, y0, x1: x1 + s, y1, cx: x1, cy: y1, s, a: { x: x1, y: y0 }, b: { x: x1 + s, y: y1 } };
      box.x1 += s;
    } else if (dir === 1) {
      const s = x1 - x0;
      q = { x0, y0: y1, x1, y1: y1 + s, cx: x0, cy: y1, s, a: { x: x1, y: y1 }, b: { x: x0, y: y1 + s } };
      box.y1 += s;
    } else if (dir === 2) {
      const s = y1 - y0;
      q = { x0: x0 - s, y0, x1: x0, y1, cx: x0, cy: y0, s, a: { x: x0, y: y1 }, b: { x: x0 - s, y: y0 } };
      box.x0 -= s;
    } else {
      const s = x1 - x0;
      q = { x0, y0: y0 - s, x1, y1: y0, cx: x1, cy: y0, s, a: { x: x0, y: y0 }, b: { x: x1, y: y0 - s } };
      box.y0 -= s;
    }
    squares.push(q);
  }
  // Разворачиваем так, чтобы большая часть построения легла на страницу (вправо и вниз от кружка)
  const sx = box.x1 - 0.5 >= 0.5 - box.x0 ? 1 : -1;
  const sy = box.y1 - 0.5 >= 0.5 - box.y0 ? 1 : -1;
  const P = (x: number, y: number): Pt => ({ x: c.x + sx * u * (x - 0.5), y: c.y + sy * u * (y - 0.5) });
  const sweep = sx * sy > 0 ? 1 : 0;

  const g = svgEl("g", { "stroke-linecap": "round" });
  svg.appendChild(g);
  const halo = svgEl("g", { stroke: "#8e5b3f", "stroke-width": 3 });
  const ink = svgEl("g", { stroke: "#f3eee7" });
  g.append(halo, ink);

  const step = 150;
  const anims: Animation[] = [];
  squares.forEach((q, i) => {
    const p0 = P(q.x0, q.y0);
    const p1 = P(q.x1, q.y1);
    const rect = `M${p0.x} ${p0.y}H${p1.x}V${p1.y}H${p0.x}Z`;
    const a = P(q.a.x, q.a.y);
    const b = P(q.b.x, q.b.y);
    const r = q.s * u;
    const arc = `M${a.x} ${a.y}A${r} ${r} 0 0 ${sweep} ${b.x} ${b.y}`;
    for (const [grp, extra] of [
      [halo, 0],
      [ink, 1],
    ] as const) {
      const sq = svgEl("path", { d: rect, "stroke-width": extra ? 1 : 2.8, opacity: extra ? 0.85 : 0.45 });
      const ar = svgEl("path", { d: arc, "stroke-width": extra ? 1.8 : 4.2, opacity: extra ? 1 : 0.85 });
      grp.append(sq, ar);
      anims.push(draw(sq, i * step, 520), draw(ar, i * step + 170, 380 + i * 25, "cubic-bezier(.3,0,.4,1)"));
    }
    // Точка в центре дуги
    const cp = P(q.cx, q.cy);
    const dot = svgEl("circle", { cx: cp.x, cy: cp.y, r: 2.8, fill: "#f3eee7", stroke: "#8e5b3f", "stroke-width": 1.2 });
    ink.appendChild(dot);
    dot.animate([{ opacity: 0, transform: "scale(0)" }, { opacity: 0.8, transform: "scale(1)" }], {
      delay: i * step + 120,
      duration: 300,
      fill: "both",
    });
    dot.style.transformOrigin = `${cp.x}px ${cp.y}px`;
  });

  coinToss(circle, "Y", 3, 1500);

  return Promise.all(anims.map((a) => a.finished)).then(() => fadeOut(svg, 700, 900));
}

// ---------- 2. волны и частицы ----------

const PALETTE = ["#8e5b3f", "#b18168", "#d9b99b", "#f3eee7", "#c98f6b", "#242621"];

function burst(layer: HTMLElement, circle: HTMLElement) {
  const c = center(circle);
  const far = Math.hypot(Math.max(c.x, innerWidth - c.x), Math.max(c.y, innerHeight - c.y));
  const jobs: Promise<unknown>[] = [];

  circle.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(0.72)", offset: 0.3 },
      { transform: "scale(1.14)", offset: 0.55 },
      { transform: "scale(0.97)", offset: 0.8 },
      { transform: "scale(1)" },
    ],
    { ...ADD, duration: 900, easing: "ease-out" },
  );

  // Кольца растут по размеру (не scale), чтобы линия оставалась тонкой
  for (let i = 0; i < 4; i++) {
    const ring = document.createElement("span");
    ring.className = "egg-ring";
    ring.style.left = `${c.x}px`;
    ring.style.top = `${c.y}px`;
    ring.style.color = PALETTE[i % 2 ? 3 : 0];
    layer.appendChild(ring);
    const R = far * (0.45 + i * 0.2);
    const sz = (r: number) => ({ width: `${r * 2}px`, height: `${r * 2}px` });
    jobs.push(
      ring.animate(
        [
          { ...sz(c.r * 0.8), opacity: 0, borderWidth: "3px" },
          { ...sz(c.r * 1.5), opacity: 1, borderWidth: "2px", offset: 0.08 },
          { ...sz(R), opacity: 0, borderWidth: "1px" },
        ],
        { delay: 220 + i * 150, duration: 1600 + i * 150, easing: "cubic-bezier(.15,.6,.3,1)", fill: "both" },
      ).finished,
    );
  }

  const n = innerWidth < 700 ? 40 : 64;
  const reach = Math.max(innerWidth, innerHeight) * 0.55;
  for (let i = 0; i < n; i++) {
    const dot = document.createElement("span");
    dot.className = "egg-dot";
    const d = 4 + Math.random() * 7;
    dot.style.width = dot.style.height = `${d}px`;
    dot.style.background = PALETTE[i % PALETTE.length];
    if (i % 5 === 0) dot.style.borderRadius = "1px";
    layer.appendChild(dot);
    // Веером в сторону страницы: кнопка в левом верхнем углу, вверх и влево лететь некуда
    const ang = (-0.3 + Math.random() * 1.1) * Math.PI;
    const dist = reach * (0.2 + Math.random() * 0.8);
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist;
    const fall = 60 + Math.random() * 120;
    const spin = (Math.random() - 0.5) * 540;
    const at = (x: number, y: number, s: number, r: number) =>
      `translate(${c.x - d / 2 + x}px, ${c.y - d / 2 + y}px) rotate(${r}deg) scale(${s})`;
    jobs.push(
      dot.animate(
        [
          { transform: at(0, 0, 0, 0), opacity: 0 },
          { transform: at(dx * 0.15, dy * 0.15, 1.2, spin * 0.1), opacity: 1, offset: 0.06 },
          { transform: at(dx, dy, 1, spin * 0.6), opacity: 1, offset: 0.5 },
          { transform: at(dx * 1.06, dy + fall, 0.6, spin), opacity: 0 },
        ],
        { delay: 260 + Math.random() * 160, duration: 2100 + Math.random() * 800, easing: "cubic-bezier(.2,.75,.35,1)", fill: "both" },
      ).finished,
    );
  }
  return Promise.all(jobs);
}

// ---------- 3. чертёж ----------

function blueprint(layer: HTMLElement, circle: HTMLElement) {
  const c = center(circle);
  const header = circle.closest("header") ?? circle;
  const h = header.getBoundingClientRect();
  const far = Math.hypot(Math.max(c.x, innerWidth - c.x), Math.max(c.y, innerHeight - c.y));

  // Лист раскрывается кругом из кружка: круглое «окно» с центром в кружке растёт через transform (это делает видеокарта,
  // clip-path перерисовывал весь экран с сеткой на каждом кадре и подтормаживал). Лист заполняет всё окно и растёт вместе с ним.
  const D = Math.ceil((far + 20) * 2);
  const wrap = document.createElement("div");
  wrap.className = "egg-reveal";
  wrap.style.width = wrap.style.height = `${D}px`;
  wrap.style.left = `${c.x - D / 2}px`;
  wrap.style.top = `${c.y - D / 2}px`;
  const paper = document.createElement("div");
  paper.className = "egg-blueprint";
  paper.style.inset = "0";
  wrap.appendChild(paper);
  layer.appendChild(wrap);
  const open = wrap.animate([{ transform: "scale(0.001)" }, { transform: "scale(1)" }], {
    duration: 850,
    easing: "cubic-bezier(.6,0,.2,1)",
    fill: "forwards",
  });

  const svg = makeSvg(layer);
  const ink = svgEl("g", { stroke: "#fff", "stroke-width": 1.2, "stroke-linecap": "round" });
  svg.appendChild(ink);
  const anims: Animation[] = [];
  const line = (d: string, delay: number, dur: number, attrs: Record<string, string | number> = {}) => {
    const p = svgEl("path", { d, ...attrs });
    ink.appendChild(p);
    anims.push(draw(p, delay, dur));
    return p;
  };
  // Засечка размерной линии (архитектурная, под 45°)
  const tick = (x: number, y: number) => `M${x - 5} ${y + 5}L${x + 5} ${y - 5}`;

  // Осевые линии через центр кружка (штрих-пунктир) — рисуются после того, как лист раскрылся
  const axis = { "stroke-width": 0.8, opacity: 0.7 };
  const hLine = line(`M0 ${c.y}H${innerWidth}`, 650, 900, axis);
  const vLine = line(`M${c.x} 0V${innerHeight}`, 750, 900, axis);
  // Окружности циркулем вокруг кружка
  [1.9, 3.4, 5.6].forEach((k, i) => {
    const r = c.r * k;
    line(`M${c.x + r} ${c.y}A${r} ${r} 0 1 1 ${c.x - r} ${c.y}A${r} ${r} 0 1 1 ${c.x + r} ${c.y}`, 900 + i * 220, 900, {
      opacity: 0.85 - i * 0.18,
    });
  });
  // Размер шапки по ширине: выносные линии, размерная линия, засечки
  const y = h.bottom + 22;
  const L = h.left + 16;
  const R = h.right - 16;
  line(`M${L} ${h.bottom - 6}V${y + 8}`, 1300, 350);
  line(`M${R} ${h.bottom - 6}V${y + 8}`, 1350, 350);
  line(`M${L - 10} ${y}H${R + 10}`, 1500, 750);
  line(tick(L, y), 2050, 200, { "stroke-width": 1.8 });
  line(tick(R, y), 2100, 200, { "stroke-width": 1.8 });
  // Размер по высоте шапки справа
  const x = Math.min(innerWidth - 10, h.right - 4);
  line(`M${x} ${h.top + 6}V${h.bottom - 6}`, 1700, 400);
  line(tick(x, h.top + 10), 2050, 200, { "stroke-width": 1.8 });
  line(tick(x, h.bottom - 10), 2100, 200, { "stroke-width": 1.8 });
  // Перекрестие центра
  line(`M${c.x - 9} ${c.y - 9}L${c.x + 9} ${c.y + 9}M${c.x + 9} ${c.y - 9}L${c.x - 9} ${c.y + 9}`, 1100, 300, { "stroke-width": 1.4 });

  // Пунктир осей после того, как они нарисованы
  Promise.all([hLine, vLine].map((p) => p.getAnimations()[0]?.finished)).then(() => {
    for (const p of [hLine, vLine]) {
      p.removeAttribute("pathLength");
      p.style.strokeDasharray = "18 5 3 5";
      p.style.strokeDashoffset = "0";
    }
  });

  coinToss(circle, "X", 2, 1400);

  return Promise.all([open.finished, ...anims.map((a) => a.finished)]).then(() => {
    // Закрытие без clip-path (он перерисовывал весь экран с сеткой на каждом кадре и подтормаживал):
    // весь слой целиком сжимается к кружку и гаснет — только transform и opacity, это делает видеокарта
    layer.style.transformOrigin = `${c.x}px ${c.y}px`;
    layer.style.willChange = "transform, opacity";
    return layer.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(0.92)", opacity: 0.85, offset: 0.35 },
        { transform: "scale(0.25)", opacity: 0 },
      ],
      { delay: 700, duration: 750, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" },
    ).finished;
  });
}
