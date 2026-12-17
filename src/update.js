// Offers a newer version from this repo's GitHub releases once at start. Nothing is downloaded without a yes.
'use strict';

const { app, dialog } = require('electron');
const fs = require('node:fs');

/**
 * @param window       gets the questions and shows the download's progress in the taskbar
 * @param log          file for the updater's messages
 * @param askAboutJobs resolves to 'stop' if running simulations may be stopped
 * @param quit         called right before the app ends itself, so that it doesn't ask again
 */
async function offerUpdate({ window, log, askAboutJobs, quit }) {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  const write = (message) => fs.appendFileSync(log, `${new Date().toISOString()} ${message?.stack ?? message}\n`);
  fs.writeFileSync(log, '');
  autoUpdater.logger = { info: write, warn: write, error: write, debug: write };
  autoUpdater.autoDownload = false;
  autoUpdater.on('error', () => {}); // the calls below reject, too
  autoUpdater.on('download-progress', ({ percent }) => window.setProgressBar(percent / 100));

  const ask = async (message, detail, yes, no) =>
    (
      await dialog.showMessageBox(window, {
        type: 'info',
        title: 'PeriHub',
        message,
        detail,
        buttons: [yes, no],
        defaultId: 0,
        cancelId: 1
      })
    ).response === 0;

  const found = await autoUpdater.checkForUpdates().catch(() => null); // offline: ask again at the next start
  if (!found?.isUpdateAvailable) return;
  const { version } = found.updateInfo;
  const about = `You have ${app.getVersion()}. The download runs in the background, you can go on working.`;
  if (!(await ask(`PeriHub ${version} is available.`, about, 'Download', 'Later'))) return;
  try {
    await autoUpdater.downloadUpdate();
  } catch (error) {
    dialog.showErrorBox(
      "PeriHub couldn't download the update",
      `${error.message}\n\nIt will ask again at the next start.`
    );
    return;
  } finally {
    window.setProgressBar(-1);
  }
  const restart = await ask(
    `PeriHub ${version} is ready.`,
    'It is installed when PeriHub closes.',
    'Restart now',
    'Later'
  );
  if (!restart || (await askAboutJobs()) !== 'stop') return;
  quit();
  autoUpdater.quitAndInstall(true, true); // no installer window, then open PeriHub again
}

module.exports = { offerUpdate };
