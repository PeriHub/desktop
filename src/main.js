// PeriHub Desktop: one window around PeriHub, which runs with PeriLab on this PC. See docs/design.md.
'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { startServers } = require('./servers');

// Python, PeriHub, PeriLab and the start script: next to the app when installed, in parts/ for development.
const parts = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'parts');
const state = app.getPath('userData');
const settingsFile = path.join(state, 'settings.json');

let servers = null;
let window = null;
let closeConfirmed = false;

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  } catch {
    return {}; // first start, or unreadable: start with the defaults
  }
}

const isPeriHub = (url) => servers !== null && URL.parse(url)?.origin === servers.url;

function fail(message, log) {
  servers?.stop();
  let lastLines = '';
  try {
    lastLines = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-8).join('\n');
  } catch {
    // no log: the message has to do
  }
  const choice = dialog.showMessageBoxSync({
    type: 'error',
    title: 'PeriHub',
    message,
    detail: lastLines,
    buttons: ['Close', 'Show log files'],
    cancelId: 0
  });
  if (choice === 1) shell.showItemInFolder(log);
  app.exit(1);
}

/** PeriHub's pages stay in the window, its API docs get their own (there is no back button), the rest is for the browser. */
function openOutside(url) {
  if (isPeriHub(url)) {
    new BrowserWindow({ width: 1100, height: 800, autoHideMenuBar: true }).loadURL(url);
  } else if (/^(https?|mailto):/i.test(url)) {
    shell.openExternal(url);
  }
}

app.on('web-contents-created', (_, contents) => {
  contents.on('will-navigate', (event) => {
    if (isPeriHub(event.url) && !new URL(event.url).pathname.startsWith('/api/')) return;
    event.preventDefault();
    openOutside(event.url);
  });
  contents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
});

ipcMain.on('session-token', (event) => {
  const trusted = event.senderFrame === window?.webContents.mainFrame && isPeriHub(event.senderFrame.url);
  event.returnValue = trusted ? servers.token : null;
});

async function confirmClose() {
  const jobs = await servers.activeJobs().catch(() => 0);
  if (jobs > 0) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      title: 'PeriHub',
      message: jobs === 1 ? 'A simulation is still running.' : `${jobs} simulations are still running.`,
      detail: 'Closing PeriHub stops it. Results written so far are kept.',
      buttons: ['Keep open', 'Stop and close'],
      defaultId: 0,
      cancelId: 0
    });
    if (response === 0) return;
  }
  closeConfirmed = true;
  app.quit();
}

async function start() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'fileMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }]));
  const allowed = ['clipboard-sanitized-write', 'fullscreen'];
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(allowed.includes(permission)));

  window = new BrowserWindow({
    width: 1500,
    height: 950,
    title: 'PeriHub',
    autoHideMenuBar: true,
    backgroundColor: '#00658b',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  window.on('close', (event) => {
    if (closeConfirmed || !servers) return;
    event.preventDefault();
    confirmClose();
  });
  window.loadFile(path.join(__dirname, 'start.html'));

  const settings = readSettings();
  const data = settings.dataFolder ?? path.join(app.getPath('documents'), 'PeriHub');
  servers = await startServers({
    parts,
    state,
    data,
    port: settings.port,
    onStop: (name, log) =>
      fail(name === 'perihub' ? 'PeriHub stopped unexpectedly.' : 'PeriLab stopped unexpectedly.', log)
  });
  // The window's own data (theme, open model) belongs to the address, so use the same port next time.
  if (settings.port !== servers.port) {
    fs.writeFileSync(settingsFile, JSON.stringify({ ...settings, port: servers.port }, null, 2));
  }
  if (await servers.ready()) await window.loadURL(`${servers.url}/perihub`);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => servers?.stop());
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      if (closeConfirmed) return; // closed while it was still starting
      fail(`PeriHub could not start: ${error.message}`, path.join(state, 'logs', 'perihub.log'));
    });
} else {
  app.quit();
}
