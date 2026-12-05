'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desktopHost', {
  onBeforeClose: callback => ipcRenderer.on('viewer:before-close', () => callback()),
  finishClose: () => ipcRenderer.send('viewer:close-ready'),
  getPathForFile: file => (webUtils && typeof webUtils.getPathForFile === 'function' ? webUtils.getPathForFile(file) : ''),
  optimizePng: id => ipcRenderer.invoke('viewer:optimize-png', id),
  saveCompressedImage: (id, format, bytes) => ipcRenderer.invoke('viewer:save-compressed-image', { id, format, bytes }),
  pinImage: (id, lang, border, textSize) => ipcRenderer.invoke('viewer:pin-image', { id, lang, border, textSize })
});

contextBridge.exposeInMainWorld('pinControls', {
  fitImage: (width, height) => ipcRenderer.send('pin:fit-image', { width, height }),
  zoom: factor => ipcRenderer.send('pin:zoom', factor),
  drag: action => ipcRenderer.send('pin:drag', action),
  setOpacity: opacity => ipcRenderer.send('pin:set-opacity', opacity),
  setAlwaysOnTop: flag => ipcRenderer.send('pin:set-top', flag),
  close: () => ipcRenderer.send('pin:close')
});
