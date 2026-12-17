// Lets the installed app update itself to a newer installer, which this check offers instead of GitHub. Windows only,
// and it replaces the installed app: for CI.
//
//     node test/update.js <installed app> <folder of its installer> <folder of the newer installer>
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const [executablePath, ...folders] = process.argv.slice(2);
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'perihub desktop update '));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' });
/** Empty while the installer replaces the app. */
const installedVersion = () =>
  powershell(`(Get-Item '${executablePath}' -ErrorAction SilentlyContinue).VersionInfo.ProductVersion`).trim();

let sent = 0;
const server = http.createServer((request, response) => {
  const name = path.basename(new URL(request.url, 'http://x').pathname);
  // Only the newer latest.yml; the installers and their block maps have different names.
  const file = [...folders]
    .reverse()
    .map((folder) => path.join(folder, name))
    .find((f) => fs.existsSync(f));
  if (!file) return response.writeHead(404).end();
  const { size } = fs.statSync(file);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Number(range[2]) : size - 1;
  response.writeHead(range ? 206 : 200, {
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` })
  });
  fs.createReadStream(file, { start, end })
    .on('data', (chunk) => (sent += chunk.length))
    .pipe(response);
});

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const source = path.join(path.dirname(executablePath), 'resources', 'app-update.yml');
  assert.match(fs.readFileSync(source, 'utf8'), /provider: github/);
  fs.writeFileSync(
    source,
    `provider: generic\nurl: http://127.0.0.1:${server.address().port}\n` +
      'useMultipleRangeRequest: false\nupdaterCacheDirName: perihub-desktop-updater\n' // as GitHub
  );
  const before = installedVersion();
  const start = Date.now();
  const app = await _electron.launch({ executablePath, args: [`--user-data-dir=${state}`] });
  const closed = new Promise((resolve) => app.process().once('exit', resolve));
  await app.firstWindow();
  await app.evaluate(
    ({ dialog }, log) => {
      const { appendFileSync } = process.getBuiltinModule('node:fs');
      dialog.showMessageBox = async (_, { message }) => {
        appendFileSync(log, `${message}\n`);
        return { response: 0 }; // Download, Restart now
      };
    },
    path.join(state, 'questions.txt')
  );
  await closed;
  for (const end = Date.now() + 600_000; !installedVersion().startsWith('99.0.0'); await sleep(2000)) {
    assert(Date.now() < end, `still ${installedVersion() || 'no app'}`);
  }
  const questions = fs.readFileSync(path.join(state, 'questions.txt'), 'utf8').trim().split('\n');
  assert.deepEqual(questions, ['PeriHub 99.0.0 is available.', 'PeriHub 99.0.0 is ready.']);
  const servers = () =>
    powershell("(Get-CimInstance Win32_Process | Where-Object CommandLine -match 'serve.py').Count");
  for (const end = Date.now() + 300_000; Number(servers()) < 2; await sleep(2000)) {
    assert(Date.now() < end, 'the new version did not open');
  }
  const seconds = Math.round((Date.now() - start) / 1000);
  console.log(`updated ${before} to ${installedVersion()} in ${seconds} s, downloaded ${Math.round(sent / 1e6)} MB`);
  execFileSync('taskkill', ['/F', '/IM', 'PeriHub.exe']);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    const log = path.join(state, 'logs', 'update.log');
    if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').slice(-4000));
    process.exit(1);
  }
);
