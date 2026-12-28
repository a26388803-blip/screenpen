const {
  app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, globalShortcut,
  screen,
} = require('electron');
const path = require('path');

let toolbarWin = null;
let tray = null;
let active = false;
let toolbarPlaced = false;

const overlays = new Map(); // display id -> BrowserWindow (one drawing layer per screen)
let boardDisplay = null; // which screen is showing the blackboard
let history = []; // which overlay (webContents id) made each change, for global undo
let redoLog = [];

let settings = { tool: 'mouse', pen: 'pen', shape: null, fillMode: 'none', width: 4, color: '#ff3b30', board: false, link: true };

// Only one copy of the app at a time
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showOverlay());
}

// ---------- drawing layers (one per display) ----------
function createOverlay() {
  const w = new BrowserWindow({
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    fullscreenable: false,
    skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  w.loadFile('overlay.html');
  w.webContents.on('did-finish-load', () => sendToOverlay(w));
  return w;
}

// Keep exactly one overlay per display, covering it below the menu bar
function syncOverlays() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map((d) => d.id));
  for (const [id, w] of overlays) {
    if (!ids.has(id)) { if (!w.isDestroyed()) w.destroy(); overlays.delete(id); }
  }
  for (const d of displays) {
    let w = overlays.get(d.id);
    if (!w || w.isDestroyed()) { w = createOverlay(); overlays.set(d.id, w); sendToOverlay(w); }
    const top = d.workArea.y;
    w.setBounds({
      x: d.bounds.x,
      y: top,
      width: d.bounds.width,
      height: d.bounds.y + d.bounds.height - top,
    });
  }
}

function eachOverlay(fn) {
  overlays.forEach((w) => { if (!w.isDestroyed()) fn(w); });
}

// The blackboard covers only the screen the toolbar was on when it was switched on
function sendToOverlay(w) {
  const board = !!settings.board && overlays.get(boardDisplay) === w;
  w.webContents.send('settings', { ...settings, board });
  // In "Select" mode clicks go straight through to the apps underneath,
  // except on the blackboard, where they would land on things you can't see
  w.setIgnoreMouseEvents(settings.tool === 'mouse' && !board);
}

function applySettings(s) {
  if (s.board && !settings.board && toolbarWin) {
    boardDisplay = screen.getDisplayMatching(toolbarWin.getBounds()).id;
  }
  settings = s;
  eachOverlay(sendToOverlay);
}

// ---------- toolbar window ----------
function createToolbar() {
  toolbarWin = new BrowserWindow({
    width: 480,
    height: 72,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  toolbarWin.setAlwaysOnTop(true, 'screen-saver', 1);
  toolbarWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  toolbarWin.loadFile('toolbar.html');
}

function placeToolbar() {
  const b = toolbarWin.getBounds();
  const cx = b.x + b.width / 2;
  const onScreen = screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return cx >= a.x && cx <= a.x + a.width && b.y >= a.y - 4 && b.y <= a.y + a.height - 30;
  });
  if (toolbarPlaced && onScreen) return;
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  toolbarWin.setPosition(Math.round(d.workArea.x + (d.workArea.width - b.width) / 2), d.workArea.y + 12);
  toolbarPlaced = true;
}

// ---------- show / hide ----------
function showOverlay() {
  if (!toolbarWin) return;
  syncOverlays();
  placeToolbar();
  eachOverlay((w) => w.showInactive());
  toolbarWin.show();
  toolbarWin.focus();
  app.focus({ steal: true });
  toolbarWin.webContents.send('activated');
  active = true;
}

function hideOverlay() {
  eachOverlay((w) => w.hide());
  if (toolbarWin) toolbarWin.hide();
  active = false;
}

function toggleOverlay() {
  active ? hideOverlay() : showOverlay();
}

// ---------- menu bar icon ----------
function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('ScreenPen: click to draw on your screen');

  tray.on('click', toggleOverlay);
  tray.on('right-click', () => {
    const menu = Menu.buildFromTemplate([
      {
        label: active ? 'Stop annotating' : 'Start annotating',
        accelerator: 'CommandOrControl+Shift+D',
        click: toggleOverlay,
      },
      { label: 'Clear drawings', click: () => runCommand('clear') },
      { type: 'separator' },
      {
        label: 'Launch at login',
        type: 'checkbox',
        checked: app.getLoginItemSettings().openAtLogin,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
      },
      { type: 'separator' },
      { label: 'Quit ScreenPen', click: () => app.quit() },
    ]);
    tray.popUpContextMenu(menu);
  });
}

// ---------- commands from the toolbar / overlays ----------
function overlayByWebContentsId(id) {
  for (const w of overlays.values()) {
    if (!w.isDestroyed() && w.webContents.id === id) return w;
  }
  return null;
}

function runCommand(cmd) {
  if (cmd === 'undo') {
    while (history.length) {
      const id = history.pop();
      const w = overlayByWebContentsId(id);
      if (w) { w.webContents.send('undo'); redoLog.push(id); break; }
    }
  } else if (cmd === 'redo') {
    while (redoLog.length) {
      const id = redoLog.pop();
      const w = overlayByWebContentsId(id);
      if (w) { w.webContents.send('redo'); history.push(id); break; }
    }
  } else if (cmd === 'clear') {
    eachOverlay((w) => w.webContents.send('clear'));
  } else if (cmd === 'close') {
    hideOverlay();
  } else if (cmd === 'select') {
    if (toolbarWin) toolbarWin.webContents.send('select');
  } else if (cmd === 'escape') {
    if (toolbarWin) toolbarWin.webContents.send('escape');
  } else if (cmd.startsWith('key:')) {
    if (toolbarWin) toolbarWin.webContents.send('key', cmd.slice(4));
  }
}

ipcMain.on('settings', (_e, s) => applySettings(s));
ipcMain.on('command', (_e, cmd) => runCommand(cmd));
ipcMain.on('changed', (e) => {
  history.push(e.sender.id);
  if (history.length > 300) history.shift();
  redoLog = [];
});
ipcMain.on('fit', (_e, w, h) => {
  if (toolbarWin && !toolbarWin.isDestroyed()) toolbarWin.setSize(Math.max(100, w), Math.max(40, h));
});

// ---------- start ----------
app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  createToolbar();
  syncOverlays();
  createTray();
  globalShortcut.register('CommandOrControl+Shift+D', toggleOverlay);
  screen.on('display-added', syncOverlays);
  screen.on('display-removed', syncOverlays);
  screen.on('display-metrics-changed', syncOverlays);
});

app.on('will-quit', () => globalShortcut.unregisterAll());
// Keep running in the menu bar when the overlay is hidden
app.on('window-all-closed', (e) => e.preventDefault());
