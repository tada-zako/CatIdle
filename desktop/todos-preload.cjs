const { contextBridge, ipcRenderer } = require('electron')
const call = (action, data) => ipcRenderer.invoke('todos', action, data)
contextBridge.exposeInMainWorld('todos', {
  minimize: () => call('minimize'),
  get: () => call('get'),
  save: (value) => call('save', value),
  toggle: (ref) => call('toggle', ref),
  remove: (ref) => call('remove', ref),
  reload: () => call('reload'),
  seen: (id) => call('seen', id),
  onChange: (fn) => ipcRenderer.on('todos-changed', () => fn()),
  onOpen: (fn) => ipcRenderer.on('todos-open', () => fn()),
})
