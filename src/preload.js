// Hands PeriHub's session to the window, before the page's own scripts run, and the data folder to its settings.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const token = ipcRenderer.sendSync('session-token'); // null for any page but PeriHub
if (token) {
  localStorage.setItem('periHubSessionToken', token);
  // Used by PeriHub's src/lib/components/admin/DataFolderSection.svelte.
  contextBridge.exposeInMainWorld('periHubDesktop', {
    dataFolder: () => ipcRenderer.invoke('data-folder'),
    changeDataFolder: () => ipcRenderer.invoke('change-data-folder')
  });
}
