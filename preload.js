const { contextBridge, ipcRenderer } = require('electron');

const INCOMING = ['settings', 'activated', 'escape', 'select', 'undo', 'redo', 'clear', 'key'];

contextBridge.exposeInMainWorld('api', {
  settings: (s) => ipcRenderer.send('settings', s),
  command: (c) => ipcRenderer.send('command', c),
  fit: (w, h) => ipcRenderer.send('fit', w, h),
  changed: () => ipcRenderer.send('changed'),
  on: (channel, cb) => {
    if (INCOMING.includes(channel)) ipcRenderer.on(channel, (_e, ...args) => cb(...args));
  },
});
