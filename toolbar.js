'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const toolbar = $('#toolbar');

// ---------- icons ----------
const ICONS = {
  pointer: '<path d="M5 3l14 7-6 2-2 6z" fill="currentColor"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  pencil: '<path d="M4 20l1.5-3.5L17 5l2 2L7.5 18.5z" stroke-width="1.5"/>',
  highlighter: '<path d="M5 17l4-1 9-9-3-3-9 9z"/><path d="M4 21h11" stroke-width="3.5" opacity=".45"/>',
  vpen: '<path d="M4 20l1-4L15 6l3 3L8 19z"/><path d="M19 3v4M17 5h4M20 13v2M19 14h2"/>',
  eraser: '<path d="M4 15l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-6 6H8z"/><path d="M10 20h10"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  save: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
  candle: '<path d="M12 2v5M12 17v5"/><rect x="8" y="7" width="8" height="10" rx="1" fill="currentColor"/>',
  board: '<rect x="3" y="4" width="18" height="13" rx="2" fill="#000"/><path d="M9 21h6M12 17v4"/>',
  line: '<path d="M5 19L19 5"/>',
  hline: '<path d="M3 12h18"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  zone: '<rect x="3" y="7" width="18" height="10" fill="currentColor" fill-opacity=".45" stroke="none"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1" {F}/>',
  ellipse: '<circle cx="12" cy="12" r="8" {F}/>',
  diamond: '<path d="M12 3l9 9-9 9-9-9z" {F}/>',
  arrow: '<path d="M5 19L19 5M10 5h9v9"/>',
  darrow: '<path d="M5 19L19 5M10 5h9v9M5 10v9h9"/>',
};

function svg(name, fill) {
  const fa = fill === 'solid' ? 'fill="currentColor"'
    : fill === 'soft' ? 'fill="currentColor" fill-opacity=".35"'
    : 'fill="none"';
  const body = (ICONS[name] || '').replace(/\{F\}/g, fa);
  return '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
}

const COLORS = ['#ff3b30', '#34c759', '#ffcc00', '#ffffff', '#000000'];

// ---------- state ----------
const state = {
  tool: 'mouse',
  pen: 'pen',
  shape: null,
  fillMode: 'none',
  width: 2,
  color: '#ff3b30',
  board: false,
  link: true,
};

function sendSettings() {
  window.api.settings({ ...state });
}

$$('[data-icon]').forEach((el) => { el.innerHTML = svg(el.dataset.icon, el.dataset.fill); });

COLORS.forEach((c) => {
  const s = document.createElement('div');
  s.className = 'swatch' + (c === '#ffffff' ? ' light' : '');
  s.dataset.color = c;
  s.style.background = c;
  $('#swatchRow').appendChild(s);
});

// ---------- horizontal / vertical layout ----------
let vertical = false;

function applyOrientation() {
  toolbar.classList.toggle('vertical', vertical);
  closePopup(true);
  fit();
}

// ---------- window size follows the open popup ----------
function fit() {
  const tb = toolbar.getBoundingClientRect();
  let w = tb.right + 8;
  let h = tb.bottom + 12;
  if (openPop) {
    const r = openPop.getBoundingClientRect();
    w = Math.max(w, r.right + 8);
    h = Math.max(h, r.bottom + 12);
  }
  if (tip.style.display === 'block') {
    const r = tip.getBoundingClientRect();
    w = Math.max(w, r.right + 8);
    h = Math.max(h, r.bottom + 8);
  }
  window.api.fit(Math.ceil(w), Math.ceil(h));
}

// ---------- popups ----------
let openPop = null;

function openPopup(id, anchor) {
  hideTip();
  closePopup(true);
  const el = $('#' + id);
  el.style.display = 'block';
  const a = anchor.getBoundingClientRect();
  const tb = toolbar.getBoundingClientRect();
  if (vertical) {
    // vertical toolbar: popup opens to the right, lined up with the button
    el.style.left = (tb.right + 8) + 'px';
    el.style.top = Math.max(8, a.top - 6) + 'px';
  } else {
    let left = a.left + a.width / 2 - el.offsetWidth / 2;
    left = Math.max(8, left);
    el.style.left = left + 'px';
    el.style.top = (tb.bottom + 8) + 'px';
  }
  openPop = el;
  fit();
}
function closePopup(skipFit) {
  if (openPop) { openPop.style.display = 'none'; openPop = null; }
  if (!skipFit) fit();
}
function togglePopup(id, anchor) {
  if (openPop && openPop.id === id) closePopup();
  else openPopup(id, anchor);
}

function markActive() {
  $$('#penRow [data-pen]').forEach((b) => b.classList.toggle('active', !state.shape && b.dataset.pen === state.pen));
  $$('#widthRow [data-w]').forEach((b) => b.classList.toggle('active', Number(b.dataset.w) === state.width));
  $$('#popDraw [data-shape]').forEach((b) =>
    b.classList.toggle('active', state.shape === b.dataset.shape && state.fillMode === b.dataset.fill));
  $$('#swatchRow .swatch').forEach((s) => s.classList.toggle('active', s.dataset.color === state.color));
  $('#colorDot').style.background = state.color;
  $('#linkBtn').classList.toggle('active', state.link);
  $('#linkBtn').textContent = state.link ? 'Link: On' : 'Link: Off';
  $('#boardBtn').classList.toggle('active', state.board);
}

// ---------- tools ----------
function setTool(tool) {
  state.tool = tool;
  $$('#toolbar [data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  closePopup();
  sendSettings();
}

$$('#toolbar [data-tool]').forEach((b) => {
  b.addEventListener('click', () => {
    const t = b.dataset.tool;
    if (t === 'draw') {
      if (state.tool === 'draw') togglePopup('popDraw', b);
      else { setTool('draw'); openPopup('popDraw', b); }
    } else {
      setTool(t);
    }
  });
});

$('#colorBtn').addEventListener('click', (e) => togglePopup('popFormat', e.currentTarget));


// Every choice in a popup applies and then closes the popup
function choose(fn) {
  fn();
  markActive();
  closePopup();
  sendSettings();
}

$$('#penRow [data-pen]').forEach((b) => b.addEventListener('click', () => choose(() => {
  state.pen = b.dataset.pen; state.shape = null; state.fillMode = 'none';
})));
$$('#widthRow [data-w]').forEach((b) => b.addEventListener('click', () => choose(() => {
  state.width = Number(b.dataset.w);
})));
$$('#popDraw [data-shape]').forEach((b) => b.addEventListener('click', () => choose(() => {
  state.shape = b.dataset.shape; state.fillMode = b.dataset.fill;
})));
$('#linkBtn').addEventListener('click', () => choose(() => {
  state.link = !state.link; state.shape = 'candle'; state.fillMode = 'none';
}));
$$('#swatchRow .swatch').forEach((s) => s.addEventListener('click', () => choose(() => {
  state.color = s.dataset.color;
})));

// ---------- actions ----------
function setBoard(on) {
  state.board = on;
  // black ink would be invisible on the blackboard
  if (on && state.color === '#000000') state.color = '#ffffff';
  markActive();
  sendSettings();
}
$('#boardBtn').addEventListener('click', () => {
  const on = !state.board;
  // turning the board on while in Select also picks the pen, ready to draw
  if (on && state.tool === 'mouse') setTool('draw');
  closePopup();
  setBoard(on);
});
$('#undoBtn').addEventListener('click', () => { closePopup(); window.api.command('undo'); });
$('#redoBtn').addEventListener('click', () => { closePopup(); window.api.command('redo'); });
$('#clearBtn').addEventListener('click', () => { closePopup(); window.api.command('clear'); });
$('#closeBtn').addEventListener('click', () => { closePopup(); window.api.command('close'); });

// clicking empty toolbar space closes any open popup
toolbar.addEventListener('mousedown', (e) => {
  if (e.target === toolbar || e.target.id === 'grip') closePopup();
});

window.addEventListener('keydown', (e) => {
  if (e.metaKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    window.api.command(e.shiftKey ? 'redo' : 'undo');
  } else if (e.key === 'Escape') {
    window.api.command('escape');
  } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
    shortcut(e.key.toLowerCase());
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- keyboard shortcuts ----------
const SHAPE_KEYS = { c: 'candle', l: 'line', h: 'hline', z: 'zone', r: 'rect', a: 'arrow' };
function shortcut(k) {
  const draw = (fn) => { if (state.tool !== 'draw') setTool('draw'); choose(fn); };
  if (SHAPE_KEYS[k]) draw(() => { state.shape = SHAPE_KEYS[k]; state.fillMode = 'none'; });
  else if (k === 'p' || k === 'v') draw(() => { state.pen = k === 'p' ? 'pen' : 'vpen'; state.shape = null; state.fillMode = 'none'; });
  else if (k === 's') setTool('mouse');
  else if (k === 'e') setTool('eraser');
  else if (k === 'm') setTool('move');
  else if (k === 'b') $('#boardBtn').click();
}
window.api.on('key', shortcut);

// ---------- messages from the menu bar icon ----------
window.api.on('activated', () => {
  state.board = false;
  setTool('draw');
  markActive();
});
window.api.on('select', () => setTool('mouse'));
window.api.on('escape', () => {
  if (state.tool === 'mouse') window.api.command('close');
  else setTool('mouse');
});

// ---------- tooltips (drawn inside the window so they are never clipped) ----------
const tip = $('#tip');
let tipTimer = null;

function hideTip() {
  clearTimeout(tipTimer);
  if (tip.style.display === 'block') {
    tip.style.display = 'none';
    fit();
  }
}

function showTip(btn) {
  if (openPop) return;
  tip.textContent = btn.dataset.tip;
  tip.style.display = 'block';
  const a = btn.getBoundingClientRect();
  const tb = toolbar.getBoundingClientRect();
  if (vertical) {
    tip.style.left = (tb.right + 8) + 'px';
    tip.style.top = Math.max(4, a.top + a.height / 2 - tip.offsetHeight / 2) + 'px';
  } else {
    tip.style.left = Math.max(4, a.left + a.width / 2 - tip.offsetWidth / 2) + 'px';
    tip.style.top = (tb.bottom + 6) + 'px';
  }
  fit();
}

$$('#toolbar [title]').forEach((b) => {
  b.dataset.tip = b.getAttribute('title');
  b.removeAttribute('title'); // stop the native tooltip, which gets clipped
  b.addEventListener('mouseenter', () => {
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => showTip(b), 350);
  });
  b.addEventListener('mouseleave', hideTip);
  b.addEventListener('mousedown', hideTip);
});

// ---------- start ----------
markActive();
applyOrientation();
sendSettings();
