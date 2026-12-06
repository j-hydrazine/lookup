const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('tree', {
  ready: (role) => ipcRenderer.invoke('ready', role),
  introduce: (action, choice) => ipcRenderer.invoke('introduce', action, choice),
  setProjection: (id) => ipcRenderer.invoke('projection-set', id),
  getDetection: () => ipcRenderer.invoke('detection-get'),
  setDetection: (kind, enabled) => ipcRenderer.invoke('detection-set', kind, enabled),
  onDetection: (fn) => { const listener=(_,data)=>fn(data);ipcRenderer.on('detection',listener);return ()=>ipcRenderer.removeListener('detection',listener); },
  action: (name, value) => ipcRenderer.invoke('action', name, value),
  feed: (files) => ipcRenderer.invoke('feed', Array.from(files).map(file => webUtils.getPathForFile(file))),
  hitAreas: (areas) => ipcRenderer.send('hit-areas', areas),
  onState: (fn) => { const listener = (_, data) => fn(data); ipcRenderer.on('state', listener); return () => ipcRenderer.removeListener('state', listener); },
  onNotice: (fn) => { const listener = (_, data) => fn(data); ipcRenderer.on('notice', listener); return () => ipcRenderer.removeListener('notice', listener); }
});
