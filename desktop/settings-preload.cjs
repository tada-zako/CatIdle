const { contextBridge, ipcRenderer } = require('electron')
const request = (op, value) => ipcRenderer.invoke('preferences', op, value)
contextBridge.exposeInMainWorld('preferences', {
  get: () => request('get'),
  apply: (value) => request('apply', value),
  install: () => request('install'),
  uninstall: () => request('uninstall'),
  batch: () => request('batch'),
  switchMode: (id) => request('switchMode', id),
  attach: () => request('attach'),
  detach: (id) => request('detach', id),
  repair: (id) => request('repair', id),
  check: (id) => request('check', id),
  history: () => request('history'),
  memory: () => request('memory'),
  manageMemory: (input) => request('manageMemory', input),
  onMemory: (fn) => ipcRenderer.on('memory-changed', () => fn()),
  clearHistory: () => request('clearHistory'),
  logging: (value) => request('logging', value),
  onHistory: (fn) => ipcRenderer.on('history-changed', () => fn()),
  replay: (sample, predict, detail) => request('replay', { sample, predict, detail }),
  onStatus: (fn) => ipcRenderer.on('hook-status', (_event, status) => fn(status)),
})
