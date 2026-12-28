'use strict';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const ERASER_PATH = 'M4 15l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-6 6H8z';
const ERASER_RADIUS = 14;
const CANDLE_W = 22;
const CANDLE_GAP = 8;
const CANDLE_SLOT = CANDLE_W + CANDLE_GAP; // candles sit on fixed columns, like bars on a chart

const slotX = (x) => Math.floor(x / CANDLE_SLOT) * CANDLE_SLOT + CANDLE_SLOT / 2;
const candleTool = () => state.tool === 'draw' && state.shape === 'candle';

const state = {
  tool: 'mouse',
  pen: 'pen',
  shape: null,
  fillMode: 'none',
  width: 2,
  color: '#ff3b30',
  board: false,
  link: true,
  objs: [],
  undo: [],
  redo: [],
  cur: null,
  fading: [],
  mouse: { x: -200, y: -200 },
  erasing: false,
  erasedThisGesture: false,
  drag: null,
};

// ---------- canvas ----------
function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render();
}
window.addEventListener('resize', resize);

// ---------- history ----------
function pushUndo() {
  state.undo.push(state.objs.slice());
  state.redo = [];
  window.api.changed();
}
function undo() {
  if (!state.undo.length) return;
  state.redo.push(state.objs.slice());
  state.objs = state.undo.pop();
  render();
}
function redo() {
  if (!state.redo.length) return;
  state.undo.push(state.objs.slice());
  state.objs = state.redo.pop();
  render();
}
function clearAll() {
  state.fading = [];
  if (state.objs.length) {
    pushUndo();
    state.objs = [];
  }
  render();
}

// ---------- drawing ----------
function smoothPath(points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.01, points[0].y);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function head(x, y, ang, len) {
  ctx.beginPath();
  ctx.moveTo(x - len * Math.cos(ang - 0.45), y - len * Math.sin(ang - 0.45));
  ctx.lineTo(x, y);
  ctx.lineTo(x - len * Math.cos(ang + 0.45), y - len * Math.sin(ang + 0.45));
  ctx.stroke();
}

function drawShape(o) {
  const { x1, y1, x2, y2 } = o;
  if (o.shape === 'hline') { // a quiet cement-grey level across the whole screen
    const level = o === state.cur ? y2 : y1;
    ctx.strokeStyle = 'rgba(150,150,150,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, level);
    ctx.lineTo(window.innerWidth, level);
    ctx.stroke();
    return;
  }
  if (o.shape === 'zone') { // grey fill, no border
    ctx.fillStyle = 'rgba(150,150,150,0.25)';
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    return;
  }
  if (o.shape === 'candle') {
    // open = where you press, close = where you are now, wicks = highest / lowest point reached
    const up = y2 < y1; // price went up (screen y goes down as price rises)
    const col = up ? '#34c759' : '#ff3b30';
    const top = Math.min(y1, y2), bot = Math.max(y1, y2);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, Math.min(o.hi, top));
    ctx.lineTo(x1, Math.max(o.lo, bot));
    ctx.stroke();
    ctx.fillRect(x1 - CANDLE_W / 2, top, CANDLE_W, Math.max(2, bot - top));
    return;
  }
  if (o.shape === 'line' || o.shape === 'arrow' || o.shape === 'darrow') {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const len = 12 + o.width * 2;
    if (o.shape !== 'line') head(x2, y2, Math.atan2(y2 - y1, x2 - x1), len);
    if (o.shape === 'darrow') head(x1, y1, Math.atan2(y1 - y2, x1 - x2), len);
    return;
  }
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  ctx.beginPath();
  if (o.shape === 'rect') ctx.rect(x, y, w, h);
  else if (o.shape === 'ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
  }
  if (o.fillMode === 'solid') { ctx.fill(); ctx.stroke(); }
  else if (o.fillMode === 'soft') { ctx.globalAlpha *= 0.35; ctx.fill(); }
  else ctx.stroke();
}

function drawObj(o, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineWidth = o.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (o.type === 'stroke' || o.type === 'vstroke') {
    let w = o.width;
    if (o.pen === 'highlighter') {
      ctx.globalAlpha = alpha * 0.35;
      w = o.width * 4;
      ctx.lineCap = 'butt';
    } else if (o.pen === 'pencil') {
      w = Math.max(1, o.width * 0.6);
    }
    ctx.lineWidth = w;
    smoothPath(o.points);
    ctx.stroke();
  } else if (o.type === 'shape') {
    drawShape(o);
  }
  ctx.restore();
}

function drawEraserCursor() {
  const { x, y } = state.mouse;
  if (x < -100) return;
  ctx.save();
  // eraser area
  ctx.beginPath();
  ctx.arc(x, y, ERASER_RADIUS, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();
  // eraser icon
  ctx.translate(x - 17, y - 17);
  ctx.scale(34 / 24, 34 / 24);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const body = new Path2D(ERASER_PATH);
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.stroke(body);
  ctx.fillStyle = '#ffffff';
  ctx.fill(body);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#222222';
  ctx.stroke(body);
  ctx.restore();
}

function drawCrosshair() {
  const { x, y } = state.mouse;
  if (x < -100) return;
  const cx = state.cur && state.cur.shape === 'candle' ? state.cur.x1 : slotX(x);
  ctx.save();
  ctx.strokeStyle = 'rgba(140,140,150,0.45)';
  ctx.lineWidth = 0.75;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, window.innerHeight);
  ctx.moveTo(0, y);
  ctx.lineTo(window.innerWidth, y);
  ctx.stroke();
  // linked: mark where this candle will open
  const open = state.cur ? null : prevClose(cx, y);
  if (open !== null) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(45,108,246,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - CANDLE_W / 2, open);
    ctx.lineTo(cx + CANDLE_W / 2, open);
    ctx.stroke();
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (state.board) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  }
  const isZone = (o) => o && o.shape === 'zone';
  state.objs.filter(isZone).forEach((o) => drawObj(o));
  if (isZone(state.cur)) drawObj(state.cur);
  state.objs.filter((o) => !isZone(o)).forEach((o) => drawObj(o));
  if (state.cur && !isZone(state.cur)) drawObj(state.cur);

  const now = performance.now();
  state.fading.forEach((f) => {
    const age = now - f.t0;
    const a = age < 1800 ? 1 : Math.max(0, 1 - (age - 1800) / 1700);
    drawObj(f, a);
  });

  if (state.tool === 'eraser') drawEraserCursor();
  if (candleTool()) drawCrosshair();
}

// fade-out loop for the vanishing pen
let animating = false;
function fadeLoop() {
  const now = performance.now();
  state.fading = state.fading.filter((f) => now - f.t0 < 3500);
  render();
  if (state.fading.length) requestAnimationFrame(fadeLoop);
  else animating = false;
}
function startFade() {
  if (!animating) { animating = true; requestAnimationFrame(fadeLoop); }
}

// ---------- eraser hit testing ----------
function samplePoints(o) {
  const pts = [];
  const seg = (x1, y1, x2, y2) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
    for (let i = 0; i <= n; i++) pts.push({ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n });
  };
  if (o.type === 'stroke') return o.points;
  if (o.type !== 'shape') return pts;
  if (['line', 'arrow', 'darrow'].includes(o.shape)) { seg(o.x1, o.y1, o.x2, o.y2); return pts; }
  if (o.shape === 'rect') {
    seg(o.x1, o.y1, o.x2, o.y1); seg(o.x2, o.y1, o.x2, o.y2);
    seg(o.x2, o.y2, o.x1, o.y2); seg(o.x1, o.y2, o.x1, o.y1);
  } else if (o.shape === 'diamond') {
    const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2;
    seg(mx, o.y1, o.x2, my); seg(o.x2, my, mx, o.y2); seg(mx, o.y2, o.x1, my); seg(o.x1, my, mx, o.y1);
  } else if (o.shape === 'ellipse') {
    const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
    const rx = Math.abs(o.x2 - o.x1) / 2, ry = Math.abs(o.y2 - o.y1) / 2;
    for (let a = 0; a < Math.PI * 2; a += 0.08) pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return pts;
}

function hit(o, x, y, r) {
  if (o.shape === 'hline') return Math.abs(y - o.y1) <= r;
  if (o.shape === 'zone') {
    return x >= Math.min(o.x1, o.x2) && x <= Math.max(o.x1, o.x2) &&
      y >= Math.min(o.y1, o.y2) && y <= Math.max(o.y1, o.y2);
  }
  if (o.type === 'shape' && o.shape === 'candle') {
    return Math.abs(x - o.x1) <= CANDLE_W / 2 + r && y >= Math.min(o.hi, o.y1, o.y2) - r &&
      y <= Math.max(o.lo, o.y1, o.y2) + r;
  }
  if (o.type === 'shape' && o.fillMode !== 'none' && !['line', 'arrow', 'darrow'].includes(o.shape)) {
    if (x >= Math.min(o.x1, o.x2) && x <= Math.max(o.x1, o.x2) &&
        y >= Math.min(o.y1, o.y2) && y <= Math.max(o.y1, o.y2)) return true;
  }
  return samplePoints(o).some((p) => Math.hypot(p.x - x, p.y - y) < r);
}

function eraseAt(x, y) {
  const keep = state.objs.filter((o) => !hit(o, x, y, ERASER_RADIUS));
  if (keep.length !== state.objs.length) {
    if (!state.erasedThisGesture) { pushUndo(); state.erasedThisGesture = true; }
    state.objs = keep;
  }
}

// ---------- candles ----------
function sameCandleSpot(a, b) {
  return a.shape === 'candle' && a.x1 === b.x1 && a.hi <= b.lo && b.hi <= a.lo;
}

// Linked candles: the close of the nearest candle to the left is where the next one opens
function prevClose(cx, y) {
  if (!state.link) return null;
  let best = null;
  state.objs.forEach((o) => {
    if (o.shape !== 'candle' || o.x1 >= cx) return;
    if (!best || o.x1 > best.x1 || (o.x1 === best.x1 && Math.abs(o.y2 - y) < Math.abs(best.y2 - y))) best = o;
  });
  return best ? best.y2 : null;
}

// ---------- move ----------
function topObjectAt(x, y) {
  const order = state.objs.filter((o) => o.shape === 'zone').concat(state.objs.filter((o) => o.shape !== 'zone'));
  for (let i = order.length - 1; i >= 0; i--) if (hit(order[i], x, y, 8)) return order[i];
  return null;
}

// returns a shifted copy, so that undo still holds the original
function moved(o, dx, dy) {
  if (o.points) return { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  const m = { ...o, x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy };
  if (o.shape === 'candle') m.x1 = m.x2 = slotX(m.x1);
  if (o.hi !== undefined) { m.hi = o.hi + dy; m.lo = o.lo + dy; }
  return m;
}

function dragTo(x, y) {
  const d = state.drag;
  if (!d.saved) {
    if (Math.hypot(x - d.x, y - d.y) < 2) return;
    pushUndo();
    d.saved = true;
  }
  const next = moved(d.original, x - d.x, y - d.y);
  state.objs = state.objs.map((o) => (o === d.current ? next : o));
  d.current = next;
}

// ---------- mouse ----------
function newStroke(type, x, y) {
  return {
    type,
    pen: type === 'vstroke' ? 'pen' : state.pen,
    color: state.color,
    width: state.width,
    points: [{ x, y }],
  };
}

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const x = e.clientX, y = e.clientY;
  state.mouse = { x, y };

  if (state.tool === 'draw') {
    if (state.shape) {
      const sx = state.shape === 'candle' ? slotX(x) : x;
      const linked = state.shape === 'candle' ? prevClose(sx, y) : null;
      const open = linked === null ? y : linked;
      state.cur = { type: 'shape', shape: state.shape, fillMode: state.fillMode, color: state.color,
        width: state.width, x1: sx, y1: open, x2: sx, y2: y, hi: Math.min(open, y), lo: Math.max(open, y) };
    } else if (state.pen === 'vpen') {
      state.cur = newStroke('vstroke', x, y);
    } else {
      state.cur = newStroke('stroke', x, y);
    }
  } else if (state.tool === 'move') {
    const target = topObjectAt(x, y);
    if (target) state.drag = { x, y, original: target, current: target, saved: false };
  } else if (state.tool === 'eraser') {
    state.erasing = true;
    state.erasedThisGesture = false;
    eraseAt(x, y);
  }
  render();
});

canvas.addEventListener('mousemove', (e) => {
  const x = e.clientX, y = e.clientY;
  state.mouse = { x, y };
  if (state.drag) { dragTo(x, y); render(); }
  if (state.cur) {
    if (state.cur.points) state.cur.points.push({ x, y });
    else {
      state.cur.x2 = state.cur.shape === 'candle' ? state.cur.x1 : x;
      state.cur.y2 = y;
      if (state.cur.hi !== undefined) {
        state.cur.hi = Math.min(state.cur.hi, y);
        state.cur.lo = Math.max(state.cur.lo, y);
      }
    }
  }
  if (state.erasing) eraseAt(x, y);
  if (state.cur || state.tool === 'eraser' || candleTool()) render();
});

window.addEventListener('mouseup', () => {
  if (state.cur) {
    const c = state.cur;
    state.cur = null;
    if (c.type === 'vstroke') {
      state.fading.push({ ...c, t0: performance.now() });
      startFade();
    } else if (c.shape === 'hline' || !(c.type === 'shape' && c.x1 === c.x2 && c.y1 === c.y2)) {
      if (c.shape === 'hline') c.y1 = c.y2; // the level lands where you let go
      pushUndo();
      if (c.shape === 'candle') state.objs = state.objs.filter((o) => !sameCandleSpot(o, c));
      state.objs.push(c);
    }
    render();
  }
  state.erasing = false;
  state.drag = null;
});

document.addEventListener('mouseleave', () => {
  state.mouse = { x: -200, y: -200 };
  if (state.tool === 'eraser' || candleTool()) render();
});

// ---------- messages ----------
function updateCursor() {
  canvas.style.cursor = state.tool === 'eraser' || candleTool() ? 'none'
    : state.tool === 'mouse' ? 'default' : state.tool === 'move' ? 'grab' : 'crosshair';
}

window.api.on('settings', (s) => {
  Object.assign(state, {
    tool: s.tool, pen: s.pen, shape: s.shape, fillMode: s.fillMode, width: s.width, color: s.color,
    board: !!s.board, link: s.link !== false,
  });
  updateCursor();
  render();
});
window.api.on('undo', undo);
window.api.on('redo', redo);
window.api.on('clear', clearAll);

window.addEventListener('keydown', (e) => {
  if (e.metaKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    window.api.command(e.shiftKey ? 'redo' : 'undo');
  } else if (e.key === 'Escape') {
    window.api.command('escape');
  } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && e.key.length === 1) {
    window.api.command('key:' + e.key.toLowerCase());
  }
});
// right-click anywhere switches back to Select
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (state.tool !== 'mouse') {
    state.cur = null;
    state.erasing = false;
    window.api.command('select');
  }
});

resize();
updateCursor();
