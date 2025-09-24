/**
 * @typedef {{x:number, y:number}} Point
 */

// Geometry constants
const EPS = 1e-9;
const EPS2 = EPS * EPS;

// UI state
const canvas = document.getElementById('canvas');
const wrap = document.getElementById('canvasWrap');
const ctx = canvas.getContext('2d');
const select = document.getElementById('polySelect');
const statusEl = document.getElementById('status');
const customControls = document.getElementById('customControls');
const btnReset = document.getElementById('btnReset');
const btnClose = document.getElementById('btnClose');

// Device pixel ratio handling for crisp canvas
function resizeCanvasToDisplaySize() {
  const ratio = window.devicePixelRatio || 1;
  const rect = wrap.getBoundingClientRect();
  const width = Math.max(300, Math.floor(rect.width));
  const height = Math.max(300, Math.floor(rect.height));
  if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
}

// Preset polygons
/** @type {Record<string, Point[]>} */
const PRESETS = {
  square: [
    { x: 120, y: 120 },
    { x: 480, y: 120 },
    { x: 480, y: 480 },
    { x: 120, y: 480 },
  ],
  concaveL: [
    { x: 140, y: 140 },
    { x: 420, y: 140 },
    { x: 420, y: 220 },
    { x: 240, y: 220 },
    { x: 240, y: 480 },
    { x: 140, y: 480 },
  ],
  triangle: [
    { x: 160, y: 500 },
    { x: 400, y: 140 },
    { x: 560, y: 500 },
  ],
  custom: [],
};

/** @type {Point[]} */
let polygon = PRESETS.square.map((p) => ({ ...p }));

/** @type {Point} */
let pos = { x: 300, y: 300 };

let draggingPos = false;

const dragRadius = 10; // pixels

const eps = 1e-9;
// // Vector helpers
/** @param {Point} a @param {Point} b */ const sub = (a, b) => ({
  x: a.x - b.x,
  y: a.y - b.y,
});
/** @param {Point} a @param {Point} b */ const add = (a, b) => ({
  x: a.x + b.x,
  y: a.y + b.y,
});
/** @param {Point} v @param {number} s */ const mul = (v, s) => ({
  x: v.x * s,
  y: v.y * s,
});
/** @param {Point} a @param {Point} b */ const dot = (a, b) => a.x * b.x + a.y * b.y;
/** @param {Point} a @param {Point} b */ const cross = (a, b) => a.x * b.y - a.y * b.x;
/** @param {Point} v */ const len2 = (v) => v.x * v.x + v.y * v.y;
/** @param {number} v @param {number} min @param {number} max */ const clamp = (v, min, max) =>
  Math.max(min, Math.min(max, v));

/**
 * Returns:
 * - pos if pos is inside the polygon or exactly on an edge,
 * - otherwise the closest point on the polygon boundary to pos.
 */

// Helper: closest point on segment AB to point P
function closestPointOnSegment(A, B, P) {
  const vx = B.x - A.x;
  const vy = B.y - A.y;
  const wx = P.x - A.x;
  const wy = P.y - A.y;
  const len2 = vx * vx + vy * vy;
  if (len2 <= eps) {
    // A and B are effectively the same point
    return { x: A.x, y: A.y };
  }
  let t = (wx * vx + wy * vy) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: A.x + t * vx, y: A.y + t * vy };
}

// Helper: check if P lies exactly on segment AB (within epsilon)
function pointOnSegment(P, A, B) {
  const cross = (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x);
  if (Math.abs(cross) > 1e-8) return false; // not collinear
  // check bounding box
  if (
    P.x < Math.min(A.x, B.x) - eps ||
    P.x > Math.max(A.x, B.x) + eps ||
    P.y < Math.min(A.y, B.y) - eps ||
    P.y > Math.max(A.y, B.y) + eps
  ) {
    return false;
  }
  return true;
}

// Helper: point-in-polygon using ray-casting (even-odd rule)
function pointInPolygon(P, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x,
      yi = polygon[i].y;
    const xj = polygon[j].x,
      yj = polygon[j].y;
    const intersect = yi > P.y !== yj > P.y && P.x < ((xj - xi) * (P.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointInPolygon(poly, pos) {
  if (!poly || poly.length === 0) return pos;

  // Special-case small polygons
  if (poly.length === 1) return poly[0];
  if (poly.length === 2) {
    const cp = closestPointOnSegment(poly[0], poly[1], pos);
    // if pos is on the segment return pos
    if (pointOnSegment(pos, poly[0], poly[1])) return pos;
    return cp;
  }

  // If point is exactly on any edge -> return pos
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (pointOnSegment(pos, a, b)) return pos;
  }

  // If inside polygon -> return pos
  if (pointInPolygon(pos, poly)) return pos;

  // Otherwise find the closest point on all edges
  let best = null;
  let bestDist2 = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cp = closestPointOnSegment(a, b, pos);
    const dx = pos.x - cp.x;
    const dy = pos.y - cp.y;
    const dist2 = dx * dx + dy * dy;
    if (dist2 < bestDist2) {
      bestDist2 = dist2;
      best = cp;
    }
  }
  // best should never be null here since poly.length >= 3
  return best;
}

// Drawing
function clear() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

/** @param {Point[]} poly */
function drawPolygon(poly) {
  if (poly.length === 0) return;
  ctx.lineWidth = 2;
  ctx.strokeStyle = getCssVar('--primary');
  ctx.fillStyle = withAlpha(getCssVar('--primary'), 0.12);

  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // vertices
  ctx.fillStyle = getCssVar('--primary');
  for (const v of poly) {
    drawCircle(v.x, v.y, 3);
  }
}

function drawPos(p) {
  ctx.fillStyle = getCssVar('--warning');
  drawCircle(p.x, p.y, 6);
  ctx.font = '12px ui-sans-serif, system-ui';
  ctx.fillStyle = '#e8eef5';
  ctx.fillText('pos', p.x + 8, p.y - 8);
}

function drawClosest(p, c) {
  // segment
  ctx.lineWidth = 2;
  ctx.strokeStyle = getCssVar('--success');
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(c.x, c.y);
  ctx.stroke();

  // closest point
  ctx.fillStyle = getCssVar('--accent');
  drawCircle(c.x, c.y, 5);
  ctx.font = '12px ui-sans-serif, system-ui';
  ctx.fillStyle = '#e8eef5';
  ctx.fillText('closest', c.x + 8, c.y - 8);
}

function drawCircle(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}

function getCssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function withAlpha(rgbHex, alpha) {
  // Accept #RRGGBB or rgb(a)
  if (rgbHex.startsWith('#') && rgbHex.length === 7) {
    const r = parseInt(rgbHex.slice(1, 3), 16);
    const g = parseInt(rgbHex.slice(3, 5), 16);
    const b = parseInt(rgbHex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (rgbHex.startsWith('rgb')) {
    return rgbHex.replace('rgb', 'rgba').replace(')', `, ${alpha})`);
  }
  return rgbHex;
}

function updateStatus(poly, p, c) {
  const d = Math.sqrt(len2(sub(p, c)));
  statusEl.textContent = `Distance: ${d.toFixed(2)} px | Closest: (${c.x.toFixed(1)}, ${c.y.toFixed(
    1
  )})`;
}

function draw() {
  clear();
  drawPolygon(polygon);
  const c = closestPointInPolygon(polygon, pos);
  drawPos(pos);

  // Only draw closest if it's different from pos
  if (!(c.x === pos.x && c.y === pos.y)) {
    drawClosest(pos, c);
  }

  updateStatus(polygon, pos, c);
}

// Mouse interactions: mousedown / mousemove / mouseup
function canvasPointFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  return { x, y };
}

function isNear(p, q, r) {
  return Math.hypot(p.x - q.x, p.y - q.y) <= r;
}

// All listeners
canvas.addEventListener('mousedown', (e) => {
  const p = canvasPointFromEvent(e);
  // Dragging pos?
  if (isNear(p, pos, dragRadius + 6)) {
    draggingPos = true;
    e.preventDefault();
    return;
  }
  // Custom add vertex if in custom mode
  if (select.value === 'custom') {
    PRESETS.custom.push(p);
    polygon = PRESETS.custom;
    draw();
  }
});

canvas.addEventListener('mousemove', (e) => {
  if (!draggingPos) return;
  let p = canvasPointFromEvent(e);
  pos = p;
  draw();
});

window.addEventListener('mouseup', () => {
  draggingPos = false;
});

// Controls
select.addEventListener('change', () => {
  const key = select.value;
  if (key === 'custom') {
    customControls.hidden = false;
    polygon = PRESETS.custom;
  } else {
    customControls.hidden = true;
    polygon = PRESETS[key].map((p) => ({ ...p }));
  }
  // Reset pos to sensible location
  pos = { x: 300, y: 300 };
  draw();
});

btnReset.addEventListener('click', () => {
  PRESETS.custom.length = 0;
  polygon = PRESETS.custom;
  draw();
});

window.addEventListener('resize', () => {
  resizeCanvasToDisplaySize();
  draw();
});

// Init
resizeCanvasToDisplaySize();
draw();
