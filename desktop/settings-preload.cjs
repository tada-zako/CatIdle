const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('preferences', {
  get: () => ipcRenderer.invoke('preferences', 'get'),
  onStatus: (fn) => ipcRenderer.on('hook-status', (_event, value) => fn(value)),
  apply: (input) => ipcRenderer.invoke('preferences', 'apply', input),
  attach: () => ipcRenderer.invoke('preferences', 'attach'),
  detach: () => ipcRenderer.invoke('preferences', 'detach'),
})
