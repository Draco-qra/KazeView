'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desktopHost', {
  requestClose: () => ipcRenderer.send('viewer:request-close'),
  onBeforeClose: callback => ipcRenderer.on('viewer:before-close', (_event,attempt) => callback(attempt)),
  finishClose: (attempt,saved,lang) => ipcRenderer.send('viewer:close-ready',attempt,saved,lang),
  getPathForFile: file => (webUtils && typeof webUtils.getPathForFile === 'function' ? webUtils.getPathForFile(file) : ''),
  optimizePng: id => ipcRenderer.invoke('viewer:optimize-png', id),
  saveCompressedImage: (id, format, bytes) => ipcRenderer.invoke('viewer:save-compressed-image', { id, format, bytes }),
  setViewerFullscreen: active => ipcRenderer.invoke('viewer:set-fullscreen', active),
  onViewerFullscreenChanged: callback => ipcRenderer.on('viewer:fullscreen-changed', (_event, active) => callback(active)),
  listPins: () => ipcRenderer.invoke('viewer:list-pins'),
  managePins: (action, id = null) => ipcRenderer.invoke('viewer:manage-pins', { action, id }),
  onPinsChanged: callback => { ipcRenderer.on('viewer:pins-changed', () => callback()); },
  pinImage: (id, lang, border, textSize, name, source) => ipcRenderer.invoke('viewer:pin-image', { id, lang, border, textSize, name, source })
});

contextBridge.exposeInMainWorld('pinControls', {
  fitImage: (width, height, preview) => ipcRenderer.send('pin:fit-image', { width, height, preview }),
  onLocked: callback => { ipcRenderer.on('pin:locked', (_event, locked) => callback(locked)); },
  zoom: factor => ipcRenderer.send('pin:zoom', factor),
  drag: action => ipcRenderer.send('pin:drag', action),
  setOpacity: opacity => ipcRenderer.send('pin:set-opacity', opacity),
  setAlwaysOnTop: flag => ipcRenderer.send('pin:set-top', flag),
  close: () => ipcRenderer.send('pin:close')
});
