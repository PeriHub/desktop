// Offers a newer version from this repo's GitHub releases: at each start, and when the user asks for it in PeriHub's
// settings. Nothing is downloaded without a yes.
'use strict';

const { app, dialog } = require('electron');
const fs = require('node:fs');

// GitHub names a version as soon as it has a tag, which is before its files can be downloaded.
const NOT_PUBLISHED = ['ERR_UPDATER_CHANNEL_FILE_NOT_FOUND', 'ERR_UPDATER_LATEST_VERSION_NOT_FOUND'];

/**
 * Returns the check. With `asked` it also tells when there is nothing to update.
 *
 * @param window       gets the questions and shows the download's progress in the taskbar
 * @param log          file for the updater's messages
 * @param askAboutJobs resolves to 'stop' if running simulations may be stopped
 * @param quit         called right before the app ends itself, so that it doesn't ask again
 */
function createUpdater({ window, log, askAboutJobs, quit }) {
  let busy = false;
  let ready = null; // the downloaded version
  let autoUpdater = null;
  if (app.isPackaged) {
    ({ autoUpdater } = require('electron-updater'));
    const write = (message) => fs.appendFileSync(log, `${new Date().toISOString()} ${message?.stack ?? message}\n`);
    fs.writeFileSync(log, '');
    autoUpdater.logger = { info: write, warn: write, error: write, debug: write };
    autoUpdater.autoDownload = false;
    autoUpdater.on('error', () => {}); // the calls below reject, too
    autoUpdater.on('download-progress', ({ percent }) => window.setProgressBar(percent / 100));
  }

  const show = (message, detail, buttons = ['OK']) =>
    dialog.showMessageBox(window, {
      type: 'info',
      title: 'PeriHub',
      message,
      detail,
      buttons,
      defaultId: 0,
      cancelId: buttons.length - 1
    });
  const ask = async (message, detail, yes) => (await show(message, detail, [yes, 'Later'])).response === 0;

  async function update(asked) {
    const current = app.getVersion();
    let found;
    try {
      found = await autoUpdater.checkForUpdates();
    } catch (error) {
      // At the start this is no news: it asks again at the next one.
      if (!asked) return;
      if (NOT_PUBLISHED.includes(error.code))
        await show('There is no update yet.', `You have ${current}. A new version may be about to be released.`);
      else
        await show("PeriHub couldn't look for updates.", `Is this PC online?\n\n${error.message.split('\n')[0]}`);
      return;
    }
    if (!found?.isUpdateAvailable) {
      if (asked) await show('PeriHub is up to date.', `You have ${current}, the newest version.`);
      return;
    }
    const { version } = found.updateInfo;
    if (ready !== version) {
      const about = `You have ${current}. The download runs in the background, you can go on working.`;
      if (!(await ask(`PeriHub ${version} is available.`, about, 'Download'))) return;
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
      ready = version;
    }
    const restart = await ask(`PeriHub ${version} is ready.`, 'It is installed when PeriHub closes.', 'Restart now');
    if (!restart || (await askAboutJobs()) !== 'stop') return;
    quit();
    autoUpdater.quitAndInstall(); // shows the installer's progress, which then opens PeriHub again
  }

  return async function check({ asked = false } = {}) {
    if (!autoUpdater) {
      if (asked) await show('Only the installed app can be updated.');
    } else if (busy) {
      if (asked)
        await show('PeriHub is already looking for an update or downloading it.', 'It will ask you when it is ready.');
    } else {
      busy = true;
      try {
        await update(asked);
      } finally {
        busy = false;
      }
    }
  };
}

module.exports = { createUpdater };
