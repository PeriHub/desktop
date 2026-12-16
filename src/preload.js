// Hands PeriHub's session to the window, before the page's own scripts run. Nothing else is exposed to the page.
'use strict';

const { ipcRenderer } = require('electron');

const token = ipcRenderer.sendSync('session-token'); // null for any page but PeriHub
if (token) localStorage.setItem('periHubSessionToken', token);
