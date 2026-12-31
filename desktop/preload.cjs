const { contextBridge, ipcRenderer } = require('electron')
const inbound = [
  'settings',
  'cursor',
  'visible',
  'react',
  'quote',
  'notice',
  'markers',
  'wheel',
  'gesture',
  'conflicts',
  'layout',
  'todo-badge',
]
contextBridge.exposeInMainWorld('desktop', {
  init: () => ipcRenderer.invoke('init'),
  on: (name, fn) => {
    if (inbound.includes(name)) ipcRenderer.on(name, (_event, value) => fn(value))
  },
  send: (action, value) => ipcRenderer.send('pet', action, value),
})
