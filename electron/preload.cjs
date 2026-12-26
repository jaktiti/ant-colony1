/**
 * Ant Colony — Electron Secure Preload Bridge
 * Exposes a minimal, context-isolated API for mandatory desktop auto-updates.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('antDesktop', {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('desktop:get-version'),
  getUpdateState: () => ipcRenderer.invoke('desktop:get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  startDownload: () => ipcRenderer.invoke('desktop:start-download'),
  installUpdateNow: () => ipcRenderer.invoke('desktop:install-update'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  applyDisplaySettings: (opts) => ipcRenderer.invoke('desktop:apply-display-settings', opts),
  quitApp: () => ipcRenderer.invoke('desktop:quit-app'),
  onUpdateState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('desktop:update-state', listener);
    return () => ipcRenderer.removeListener('desktop:update-state', listener);
  },
});
