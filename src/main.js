// PeriHub Desktop: one window around PeriHub, which runs with PeriLab on this PC.
'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, session, shell, Tray } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { startServers } = require('./servers');
const { createUpdater } = require('./update');

// Python, PeriHub, PeriLab and the start script: next to the app when installed, in parts/ for development.
const parts = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'parts');
const state = app.getPath('userData');
const settingsFile = path.join(state, 'settings.json');

let servers = null;
let window = null;
let tray = null;
let dataFolder = null;
let checkForUpdates = null;
let closeConfirmed = false;

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  } catch {
    return {}; // first start, or unreadable: start with the defaults
  }
}

function saveSettings(changes) {
  fs.writeFileSync(settingsFile, JSON.stringify({ ...readSettings(), ...changes }, null, 2));
}

/** PeriHub's SESSION_SECRET, kept with Windows' encryption for this user. If it is lost, only the license has to be
 * entered again. */
function sessionSecret() {
  try {
    return safeStorage.decryptString(Buffer.from(readSettings().secret, 'base64'));
  } catch {
    const secret = crypto.randomBytes(32).toString('base64url');
    if (safeStorage.isEncryptionAvailable()) {
      saveSettings({ secret: safeStorage.encryptString(secret).toString('base64') });
    }
    return secret;
  }
}

/** The folder for models and results. Asks for another one while it can't be used (a missing drive, no rights). */
function findDataFolder() {
  for (;;) {
    const folder = readSettings().dataFolder ?? path.join(app.getPath('documents'), 'PeriHub');
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.rmdirSync(fs.mkdtempSync(path.join(folder, '.check-')));
      return folder;
    } catch (error) {
      const choice = dialog.showMessageBoxSync({
        type: 'error',
        title: 'PeriHub',
        message: "PeriHub can't use its data folder.",
        detail: `${folder}\n\n${error.message}`,
        buttons: ['Choose another folder', 'Try again', 'Close'],
        cancelId: 2
      });
      if (choice === 2) return null;
      if (choice === 0) {
        const [chosen] = dialog.showOpenDialogSync({ properties: ['openDirectory', 'createDirectory'] }) ?? [];
        if (chosen) saveSettings({ dataFolder: chosen });
      }
    }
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

const trusted = (event) => event.senderFrame === window?.webContents.mainFrame && isPeriHub(event.senderFrame.url);

ipcMain.on('session-token', (event) => {
  event.returnValue = trusted(event) ? servers.token() : null;
});

ipcMain.handle('data-folder', (event) => (trusted(event) ? dataFolder : null));

ipcMain.handle('change-data-folder', async (event) => {
  if (!trusted(event)) return;
  const { filePaths } = await dialog.showOpenDialog(window, {
    title: 'Folder for models and results',
    defaultPath: dataFolder,
    properties: ['openDirectory', 'createDirectory']
  });
  if (!filePaths.length || filePaths[0] === dataFolder || (await askAboutJobs()) !== 'stop') return;
  saveSettings({ dataFolder: filePaths[0] });
  app.relaunch();
  quit();
});

ipcMain.handle('version', (event) => (trusted(event) ? app.getVersion() : null));

ipcMain.handle('check-for-updates', (event) => (trusted(event) ? checkForUpdates?.({ asked: true }) : null));

function quit() {
  closeConfirmed = true;
  app.quit();
}

/** 'stop' (also if nothing runs), 'background' (only offered with `background`) or 'cancel'. */
async function askAboutJobs({ background = false } = {}) {
  const jobs = await servers.activeJobs().catch(() => 0);
  if (jobs === 0) return 'stop';
  const answers = [...(background ? ['background'] : []), 'stop', 'cancel'];
  const labels = { background: 'Keep running in the background', stop: 'Stop and close', cancel: 'Cancel' };
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    title: 'PeriHub',
    message: jobs === 1 ? 'A simulation is still running.' : `${jobs} simulations are still running.`,
    detail: 'Closing PeriHub stops it. Results written so far are kept.',
    buttons: answers.map((answer) => labels[answer]),
    defaultId: 0,
    cancelId: answers.length - 1
  });
  return answers[response];
}

async function closeWindow() {
  const answer = await askAboutJobs({ background: true });
  if (answer === 'stop') quit();
  if (answer === 'background') hideInTray();
}

/** Only there while the window is hidden. */
function hideInTray() {
  tray ??= new Tray(path.join(__dirname, '..', 'build', 'icon.ico'));
  tray.setToolTip('PeriHub is running in the background');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open PeriHub', click: showWindow },
      { label: 'Close PeriHub', click: async () => (await askAboutJobs()) === 'stop' && quit() }
    ])
  );
  tray.on('click', showWindow);
  window.hide();
}

function showWindow() {
  tray?.destroy();
  tray = null;
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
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
    backgroundColor: '#0b3a4a' /* as start.html */,
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  window.on('close', (event) => {
    if (closeConfirmed || !servers) return;
    event.preventDefault();
    closeWindow();
  });
  // The median of the last starts: they range from 6 s to over 2 min (the first after an installation or a reboot),
  // and paced on the slowest, a usual start ended at 14 % of the progress.
  const { port, startTimes = [] } = readSettings();
  const sorted = startTimes.toSorted((a, b) => a - b);
  const median = sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : 0;
  window.loadFile(path.join(__dirname, 'start.html'), { query: { seconds: String(median) } });

  dataFolder = findDataFolder();
  if (!dataFolder) return quit();
  const started = Date.now();
  servers = await startServers({
    parts,
    state,
    data: dataFolder,
    port,
    secret: sessionSecret(),
    onStop: (name, log) =>
      fail(name === 'perihub' ? 'PeriHub stopped unexpectedly.' : 'PeriLab stopped unexpectedly.', log)
  });
  // The window's own data (theme, open model) belongs to the address, so use the same port next time.
  if (port !== servers.port) saveSettings({ port: servers.port });
  if (!(await servers.perilabReady())) return;
  const nextText = "document.querySelector('p').textContent = 'Starting PeriHub'";
  window.webContents.executeJavaScript(nextText).catch(() => {}); // the window may be closed by now
  if (!(await servers.perihubReady())) return;
  await window.loadURL(`${servers.url}/perihub`);
  saveSettings({ startTimes: [...startTimes, (Date.now() - started) / 1000].slice(-10) }); // for the next start's progress
  checkForUpdates = createUpdater({
    window,
    log: path.join(state, 'logs', 'update.log'),
    askAboutJobs,
    quit: () => (closeConfirmed = true)
  });
  checkForUpdates();
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showWindow);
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
