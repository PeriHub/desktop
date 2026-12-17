// Starts, protects and stops the two Python servers (server/serve.py).
'use strict';

const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const windows = process.platform === 'win32';
const exe = (name) => (windows ? `${name}.exe` : name);

/** `wanted` if it is free, else any free port. */
function freePort(wanted = 0) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (error) => (wanted ? freePort().then(resolve, reject) : reject(error)));
    server.listen(wanted, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** A session of PeriHub's one local account for 30 days: `sub` and serve.py's ACCOUNT have to match. */
function sessionToken(secret) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const text = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'desktop', exp: Math.floor(Date.now() / 1000) + 30 * 86400 })}`;
  return `${text}.${crypto.createHmac('sha256', secret).update(text).digest('base64url')}`;
}

/** MS-MPI's launcher comes with the solver, in a folder named after its content. */
function findMpiexec(solver) {
  const artifacts = path.join(solver, 'share', 'julia', 'artifacts');
  const folders = fs.existsSync(artifacts) ? fs.readdirSync(artifacts) : [];
  return [path.join(solver, 'bin'), ...folders.map((f) => path.join(artifacts, f, 'bin'))]
    .map((folder) => path.join(folder, exe('mpiexec')))
    .find((file) => fs.existsSync(file));
}

/**
 * @param parts  folder with python/, perihub/, perilab/, solver/ and server/
 * @param state  folder for the database, logs and caches
 * @param data   folder for models and results
 * @param port   preferred port of the web interface
 * @param secret PeriHub's SESSION_SECRET: signs sessions and encrypts the license, so it has to stay the same
 * @param onStop called with a server's name and log file if it ends without stop()
 */
async function startServers({ parts, state, data, port, secret, onStop }) {
  const [web, jobs] = [await freePort(port), await freePort()];
  const jobToken = crypto.randomBytes(32).toString('base64url');
  const simulations = path.join(data, 'simulations');
  const ownModels = path.join(data, 'own_models');
  const logs = path.join(state, 'logs');
  for (const folder of [simulations, ownModels, logs]) fs.mkdirSync(folder, { recursive: true });

  const solver = path.join(parts, 'solver');
  const env = {
    ...process.env,
    PYTHONUTF8: '1', // Windows would read and write files in its own code page
    PYTHONNOUSERSITE: '1',
    DEPLOYMENT_MODE: 'desktop',
    SESSION_SECRET: secret,
    DATABASE_URL: `sqlite:///${path.join(state, 'perihub.db').replaceAll('\\', '/')}`,
    SIMULATIONS_DIR: simulations,
    OWN_MODELS_DIR: ownModels,
    AUDIT_LOG_PATH: path.join(logs, 'audit.log'),
    LICENSE_CACHE_PATH: path.join(state, 'license_cache.json'),
    LOCAL_PERILAB_API_URL: `http://127.0.0.1:${jobs}`,
    LOCAL_PERILAB_API_TOKEN: jobToken,
    PERILAB_API_TOKEN: jobToken,
    // The default of the setting in PeriHub: one core stays free, so the PC can still be used.
    MAX_CORES_PER_JOB: String(Math.max(1, os.availableParallelism() - 1)),
    PERILAB_BIN: path.join(solver, 'bin', exe('PeriLab')),
    PERILAB_MPI_LAUNCHER: findMpiexec(solver) ?? '',
    PERILAB_JOBS_DIR: simulations,
    PERILAB_VERSION_FILE: path.join(parts, 'perilab', 'Project.toml')
  };
  // Another Python installation's settings would break the one that comes with the app.
  delete env.PYTHONHOME;
  delete env.PYTHONPATH;

  const python = windows ? path.join(parts, 'python', 'python.exe') : path.join(parts, 'python', 'bin', 'python3');
  let stopping = false;

  function start(name, serverPort) {
    const log = path.join(logs, `${name}.log`);
    const output = fs.openSync(log, 'w');
    const child = spawn(
      python,
      [path.join(parts, 'server', 'serve.py'), name, path.join(parts, name), String(serverPort)],
      // windowsHide: one hidden console, which the solver's processes share. detached: a process group to end.
      { env, stdio: ['ignore', output, output], windowsHide: true, detached: !windows }
    );
    fs.closeSync(output);
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      if (!stopping) onStop(name, log);
    };
    child.once('error', end);
    child.once('exit', end);
    return {
      name,
      alive: () => !ended,
      kill() {
        if (ended) return;
        // Windows ends the solver's processes with the server, see end_children_with_me().
        if (windows) child.kill();
        else process.kill(-child.pid, 'SIGKILL');
      }
    };
  }

  const servers = [start('perilab', jobs), start('perihub', web)];
  const jobHeaders = { 'X-PeriLab-Token': jobToken };

  async function answers(server, url, headers) {
    while (server.alive()) {
      const ok = await fetch(url, { headers, signal: AbortSignal.timeout(5000) }).then(
        (response) => response.ok,
        () => false
      );
      if (ok) return true;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
  }

  return {
    port: web,
    url: `http://127.0.0.1:${web}`,
    token: () => sessionToken(secret),
    /** Resolves to true once both servers answer, to false if one of them ended. */
    ready: async () =>
      (await answers(servers[0], `http://127.0.0.1:${jobs}/health`, jobHeaders)) &&
      (await answers(servers[1], `http://127.0.0.1:${web}/api/health`)),
    /** Number of simulations that wait or run. */
    async activeJobs() {
      const response = await fetch(`http://127.0.0.1:${jobs}/jobs`, {
        headers: jobHeaders,
        signal: AbortSignal.timeout(3000)
      });
      const list = await response.json();
      return list.filter((job) => ['queued', 'running'].includes(job.status)).length;
    },
    stop() {
      stopping = true;
      for (const server of servers) server.kill();
    }
  };
}

module.exports = { startServers };
