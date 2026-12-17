// End-to-end check of the real app: opens it, runs the Dogbone on one and two cores, reads the results, cancels a run,
// and closes (on Windows also kills) the app during a run. No solver process may be left.
//
//     node test/app.js [installed app]    without an argument: this repo with Electron and parts/
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const windows = process.platform === 'win32';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perihub desktop ä ')); // spaces and umlauts, as in user names
const state = path.join(root, 'state');
const data = path.join(root, 'data');
const settingsFile = path.join(state, 'settings.json');
const movedData = path.join(root, 'moved data');
const licenses = []; // what the license server was asked
const licenseServer = http.createServer(async (request, response) => {
  const { license_key: key } = JSON.parse((await request.toArray()).join(''));
  licenses.push(key);
  const answer =
    key === 'GOOD'
      ? { valid: true, features: [], modules: [], module_types: {}, download_token: 't' }
      : { valid: false, reason: 'unknown' };
  response.setHeader('Content-Type', 'application/json').end(JSON.stringify(answer));
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(what, check, seconds = 600) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const value = await check();
    if (value) return value;
  }
  throw new Error(`timed out: ${what}`);
}

/** Commands of the running solver and server processes, without the job API's version check. */
function processes() {
  const list = windows
    ? execFileSync(
        'powershell',
        ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { $_.CommandLine }'],
        { encoding: 'utf8' }
      )
    : execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' });
  const lines = list.split(/\r?\n/);
  return {
    solver: lines.filter(
      (l) => /[\\/]PeriLab(\.exe)?"? /.test(l) && !l.includes('--version') && !l.includes('mpiexec')
    ),
    servers: lines.filter((l) => /serve\.py"? (perihub|perilab) /.test(l))
  };
}

async function launch(firstStart) {
  const start = Date.now();
  const executablePath = process.argv[2];
  const args = [...(executablePath ? [] : [path.join(__dirname, '..')]), `--user-data-dir=${state}`];
  const { ELECTRON_RUN_AS_NODE, ...env } = process.env; // set if Electron itself runs this check
  env.LICENSE_SERVER_URL = `http://127.0.0.1:${licenseServer.address().port}`;
  const app = await _electron.launch({ executablePath, args, env });
  const page = await app.firstWindow();
  await page.waitForFunction('drawn >= 0'); // the loading screen's cracks
  await page.waitForURL('**/perihub', { timeout: 240_000 });
  await page.getByRole('button', { name: 'Open user settings' }).waitFor();
  // PeriHub's tour opens on the first start only.
  const tour = page.getByRole('button', { name: 'Skip tour' });
  if (firstStart) await tour.click();
  else assert.equal(await tour.count(), 0, 'the window forgot its data');
  console.log(`opens in ${Math.round((Date.now() - start) / 1000)} s`);

  const base = new URL(page.url()).origin;
  const token = await page.evaluate(() => localStorage.getItem('periHubSessionToken'));
  async function call(method, url, body) {
    const response = await fetch(`${base}/api${url}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body)
    });
    assert(response.ok, `${method} ${url}: ${response.status} ${response.ok ? '' : await response.text()}`);
    return response;
  }
  const json = async (...args) => (await call(...args)).json();

  async function run(cores, finalTime) {
    const config = await json('GET', '/models/Dogbone/config');
    config.job.tasks = cores;
    for (const solver of config.solvers) solver.params['Final Time'] = finalTime;
    await call('POST', `/workspaces/Dogbone/c${cores}/generate`, { data: config });
    return (await json('POST', `/jobs?model_name=Dogbone&model_folder_name=c${cores}`)).run_id;
  }
  async function longRun() {
    const id = await run(2, 1e-3);
    await until('both ranks of the long run', () => processes().solver.length >= 2);
    return id;
  }
  return { app, page, base, call, json, run, longRun };
}

/** Uses the settings as a user does: cores, license, data folder. */
async function checkSettings({ page, json, run }) {
  const dialog = page.getByRole('dialog');
  const settings = () => json('GET', '/admin/settings');
  const cores = Math.max(1, os.availableParallelism() - 1);
  assert.equal((await settings()).max_cores_per_job, cores);
  await dialog.getByText(data, { exact: true }).waitFor();
  assert.equal(await dialog.getByText('Guest access').count(), 0, 'settings for servers are shown');

  const field = dialog.getByLabel(/Cores per simulation/);
  await field.fill('1');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await until('the saved limit', async () => (await settings()).max_cores_per_job === 1, 10);
  await assert.rejects(run(2, 2e-7), /may use 1 core/);
  await dialog.getByRole('button', { name: 'reset', exact: true }).click();
  await until('the default limit', async () => (await settings()).max_cores_per_job === cores, 10);
  await page.screenshot({ path: path.join(root, 'settings.png') });

  async function enterLicense(key) {
    await dialog.getByLabel('License key').fill(key);
    await dialog.getByLabel('Signing secret').fill('SIGNING');
    await dialog.getByRole('button', { name: 'Save license' }).click();
  }
  await enterLicense('BAD');
  await page.getByText('refused this license: unknown').first().waitFor();
  assert.equal((await settings()).license, 'none');
  const reloaded = page.waitForEvent('load');
  await enterLicense('GOOD');
  await reloaded; // the page reads the licensed features again
  assert.equal((await settings()).license, 'entered');
  console.log('settings: core limit, license and data folder are there');
}

/** Changes the data folder in the settings, which ends the app to start it again. */
async function moveData({ app, page }) {
  await app.evaluate(({ app, dialog }, folder) => {
    app.relaunch = () => {}; // this check opens it itself
    dialog.showOpenDialog = async () => ({ filePaths: [folder] });
  }, movedData);
  const closed = new Promise((resolve) => app.process().once('exit', resolve));
  await page.getByRole('button', { name: 'Open user settings' }).click();
  await page.getByRole('button', { name: 'Change…' }).click();
  await closed;
  assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).dataFolder, movedData);
}

async function main() {
  fs.mkdirSync(state);
  fs.mkdirSync(movedData);
  await new Promise((resolve) => licenseServer.listen(0, '127.0.0.1', resolve));
  fs.writeFileSync(settingsFile, JSON.stringify({ dataFolder: data }));

  let { app, page, base, call, json, run, longRun } = await launch(true);
  assert.equal((await json('GET', '/auth/me')).role, 'admin');
  assert.equal((await fetch(`${base}/api/jobs/runs`)).status, 401, 'PeriHub is open');
  const signup = { email: 'a@example.com', password: 'longenough', display_name: 'a' };
  const headers = { 'Content-Type': 'application/json' };
  const answer = await fetch(`${base}/api/auth/signup`, { method: 'POST', headers, body: JSON.stringify(signup) });
  assert.equal(answer.status, 403, 'others can sign up');
  const [jobApi] = fs.readFileSync(path.join(state, 'logs', 'perilab.log'), 'utf8').match(/http:\/\/127\.0\.0\.1:\d+/);
  assert.equal((await fetch(`${jobApi}/jobs`)).status, 401, 'the job API is open');
  console.log('both servers are protected');

  for (const name of ['Admin', 'Log in']) assert.equal(await page.getByText(name, { exact: true }).count(), 0, name);
  await page.getByRole('button', { name: 'Open user settings' }).click();
  await page.getByRole('heading', { name: 'System' }).waitFor();
  for (const name of ['Log out', 'API keys']) assert.equal(await page.getByText(name).count(), 0, name);
  await checkSettings({ page, json, run });
  await app.evaluate(({ shell }) => (shell.openExternal = (url) => (globalThis.opened = url)));
  await page.evaluate(() => (location.href = 'https://example.com/'));
  assert.equal(await until('the link', () => app.evaluate(() => globalThis.opened), 10), 'https://example.com/');
  assert(page.url().startsWith(base), 'the window left PeriHub');

  licenses.length = 0;
  for (const cores of [1, 2]) {
    const start = Date.now();
    const id = await run(cores, 2e-7);
    await until(`run on ${cores} core(s)`, async () => {
      const { status } = await json('GET', `/jobs/${id}`);
      assert(['queued', 'running', 'done'].includes(status), status);
      return status === 'done';
    });
    const { files } = await json('GET', `/results/summary?run_id=${id}`);
    const exodus = files.find((f) => f.endsWith('.e'));
    const result = await (await call('GET', `/results/${id}/files/${exodus}`)).arrayBuffer();
    assert(result.byteLength > 10_000);
    console.log(`${cores} core(s): completed in ${Math.round((Date.now() - start) / 1000)} s, ${exodus}`);
  }

  assert(licenses.includes('GOOD') && !licenses.includes('BAD'), 'PeriLab did not get the license');
  console.log('PeriLab uses the license from the settings');

  await call('PUT', `/jobs/${await longRun()}/cancel`);
  await until('solver processes to end after cancelling', () => processes().solver.length === 0, 10);
  console.log('cancelling ends all solver processes');

  const interrupted = await longRun();
  // Answers the question about the running simulation: cancel, keep running in the background, then stop and close.
  await app.evaluate(({ dialog }) => {
    globalThis.questions = [];
    dialog.showMessageBox = async (_, { message }) => ({ response: [2, 0, 1][globalThis.questions.push(message) - 1] });
  });
  const closeWindow = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible());
  await closeWindow();
  await until('the question', () => app.evaluate(() => globalThis.questions.length === 1), 10);
  assert.deepEqual(await app.evaluate(() => globalThis.questions), ['A simulation is still running.']);
  assert(await visible());
  await closeWindow();
  await until('the window to hide', async () => !(await visible()), 10);
  await sleep(1000);
  assert(processes().solver.length >= 2, 'the run should go on in the background');
  await app.evaluate(({ app }) => app.emit('second-instance')); // opened again from the start menu
  await until('the window to come back', visible, 10);
  const closed = new Promise((resolve) => app.process().once('exit', resolve));
  await closeWindow();
  await closed;
  await until('all processes to end after closing', () => Object.values(processes()).flat().length === 0, 10);
  console.log('closing asks first, can go on in the background, then ends all processes');

  const { port } = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  ({ app, page, base, json, longRun } = await launch(false));
  assert.equal(new URL(base).port, String(port), 'the address changed');
  const { status } = await json('GET', `/jobs/${interrupted}`);
  assert(!['queued', 'running'].includes(status), `the stopped run is still shown as ${status}`);
  const { startTimes } = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.equal(startTimes.length, 2, 'the loading screen needs the durations of the last starts');
  console.log(`after a restart the stopped run is shown as ${status}`);
  if (windows) assert.equal((await json('GET', '/admin/settings')).license, 'entered', 'the license is lost');

  await moveData({ app, page });
  await until('all processes to end after the change', () => Object.values(processes()).flat().length === 0, 10);
  ({ app, page, json, longRun } = await launch(false));
  await page.getByRole('button', { name: 'Open user settings' }).click();
  await page.getByText(movedData, { exact: true }).waitFor();
  assert(fs.existsSync(path.join(movedData, 'simulations')), 'the new data folder is not used');
  console.log('the data folder can be changed');

  if (windows) {
    await longRun();
    // Not app.process(), which is only the shell around it.
    process.kill(await app.evaluate(() => process.pid)); // TerminateProcess, like a crash
    await until('all processes to end after a crash', () => Object.values(processes()).flat().length === 0, 10);
    console.log('a crash ends all processes, too');
  } else {
    await app.close();
  }
  console.log(`ok, files are in ${root}`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    console.error(`files are in ${root}`);
    process.exit(1); // Playwright ends the app
  }
);
