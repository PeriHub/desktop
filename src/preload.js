// Hands PeriHub's session to the window, before the page's own scripts run, and what its settings need.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const token = ipcRenderer.sendSync('session-token'); // null for any page but PeriHub
if (token) {
  localStorage.setItem('periHubSessionToken', token);
  // Described in PeriHub's src/lib/desktop.ts.
  contextBridge.exposeInMainWorld('periHubDesktop', {
    dataFolder: () => ipcRenderer.invoke('data-folder'),
    changeDataFolder: () => ipcRenderer.invoke('change-data-folder'),
    version: () => ipcRenderer.invoke('version'),
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates')
  });
}
