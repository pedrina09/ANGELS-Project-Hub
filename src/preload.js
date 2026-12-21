'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('angelsDesktop', {
  version: () => ipcRenderer.invoke('angels:version'),
  checkForUpdates: () => ipcRenderer.invoke('angels:check-updates'),
  installUpdate: () => ipcRenderer.invoke('angels:install-update'),
  onUpdateStatus: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('angels:update-status', listener);
    return () => ipcRenderer.removeListener('angels:update-status', listener);
  }
});
