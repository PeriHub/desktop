# PeriHub Desktop: design

Status: approved, 2026-12-16; settings changed 2026-12-17. All 4 steps are built, see Order of work.

Marks: **[agreed]** was decided together, **[proposal]** was suggested in this document and approved with it.

## Why

Students, single users and companies without server infrastructure can't run PeriHub today: it needs Docker and
someone to set it up. PeriHub Desktop is one installer that brings everything from the model to the results onto one
Windows PC. [agreed]

## Goals

- Install without Docker, a terminal or admin rights, then open straight into the editor. No login. [proposal]
- Simulations run on the PC itself, on one or several cores. An external PeriLab server can be added. [agreed]
- The same PeriHub as on a server: no copied or forked code. [proposal]
- Additive features work with a license key entered in the settings. Everything else works without one. [proposal]
- The app offers new versions and updates itself. [proposal]

## Not in the first version

- Mac: possible later, not in focus. PeriLab has no Mac build yet. [agreed]
- Linux: the Docker setup stays the way to go. [proposal]
- Several users, teams, single sign-on, mail, guest access and Slurm clusters. [proposal]

## It has failed if

- a student has to troubleshoot the installation, or
- the desktop version falls behind the server version, or
- another program or website on the PC can run code through the app.

## Approaches

|                              | For                                                    | Against                                                      |
| ---------------------------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| **Electron (chosen)**        | same display everywhere, updates built in, widely used | own Chromium to keep up to date, larger download             |
| Python window (`pywebview`)  | less to maintain, smaller                              | own update mechanism, display depends on the installed Edge  |
| Tray icon and normal browser | least work                                             | doesn't feel like an app, easy to leave a simulation running |

A separate repo, `PeriHub/desktop`, keeps Electron and the large Windows builds out of PeriHub. [agreed]

## How it works

```
PeriHub.exe (Electron)
 |- window ------------> http://127.0.0.1:<free port>/
 |- backend (Python) --- serves the web interface at / and the PeriHub API at /api
 |- job API (Python) --- PeriLab's app/, on a second free port
      |- PeriLab.exe, or mpiexec.exe -n N PeriLab.exe
```

1. Electron picks two free ports, creates the secrets and starts both Python programs, bound to 127.0.0.1 only.
2. A small start script in this repo runs the database migration, then mounts the PeriHub app at `/api` and the built
   web interface at `/`. This replaces nginx, and PeriHub itself needs no change for it.
3. A start screen shows the progress until both answer. The first solver start on a new PC is slow: 40 s in the test,
   of which the simulation took 6 s. The job API's
   license check starts the solver once in the background, so the first simulation is usually past that.
4. When the window closes while a simulation runs, the app asks: keep running in the tray, or stop it. On exit it
   ends every process it started, including all MPI ranks (Windows job object), also after a crash.

### No login, but protected

PeriHub runs Python from own models, and PeriLab can run Julia from an input deck. Any website open in a browser on the
same PC can send requests to local ports, so "only reachable locally" is not enough.

- **PeriHub:** keeps its normal login. The start script creates the one local account, an admin so that own models work,
  without a password. Signup is closed. Electron makes the session secret, signs a session for that account at each start
  and hands it to the window. (Changed while building: the first plan was a random password kept with Windows'
  encryption, which could get lost.)
- **PeriLab's job API:** has no protection today. It gets an optional token: when `PERILAB_API_TOKEN` is set, every
  request needs it. PeriHub sends it for the local solver.
- **Electron:** no Node.js access in the window, navigation only inside the app, other links open in the browser.

### Files

| What                                    | Where                                               |
| --------------------------------------- | --------------------------------------------------- |
| Program, Python, solver                 | `%LOCALAPPDATA%\Programs\PeriHub`                   |
| Models, results, own models             | `Documents\PeriHub`, can be changed in the settings |
| Database, settings, logs, license cache | `%APPDATA%\PeriHub`                                 |

Updates replace only the program folder. Uninstalling keeps models and results. `Documents` is often synced by OneDrive
in companies; the app warns and suggests another folder, because large results would be uploaded.

### Settings

No window of their own: PeriHub's admin settings, which the desktop app shows in the **Settings** dialog. A value saved
there wins over `.env` or the default until it is reset, on a server as on the desktop. [agreed]

- License key and signing secret. PeriHub checks them with the license server, stores them encrypted in its database and
  sends them to its own PeriLab with each request, so nothing has to be restarted. An external PeriLab never gets them.
- Address of an external PeriLab, and the number of cores a simulation may use (default: all logical cores but one).
- Data folder: the one setting Electron keeps (`settings.json` in `%APPDATA%`), since PeriHub needs it before it starts. A
  change restarts the app; existing files stay where they are. If the folder can't be used, the app asks for another one.

The encryption uses PeriHub's session secret. Electron keeps it in `settings.json`, encrypted by Windows for this user. If
it is lost, only the license has to be entered again.

### Installer and updates

`electron-builder` makes a per-user installer, `electron-updater` gets updates from this repo's GitHub releases. The app
looks once at each start and asks before it downloads and before it restarts. CI lets the installed app update itself to
a newer test installer. A tag `v<version>` makes a draft release; the apps see it once it is published.

The solver is large, see below. The installer includes it, so it also works on PCs
without internet access and there is only one download to test. A solver that hasn't changed shouldn't be downloaded
again with each update; if the updater can't do that well, the solver becomes a separate download on first start.

PeriLab's build now removes what only developers need (`.github/slim_build.sh`): on GitHub 1,778 MB in 10,568 files
became 1,468 MB in 752 files, and the download went from 447 to 379 MB. Where the size came from:

| Part                                                  | Unpacked            | Zipped         | Can it go?                                    |
| ----------------------------------------------------- | ------------------- | -------------- | --------------------------------------------- |
| Headers, link libraries, docs, build logs in `share/` | 206 MB, 9,820 files | 36 MB          | gone, only compilers need them                |
| Debug data in `PeriLab.exe`                           | 95 MB               | not measured   | gone                                          |
| Compiled code and data in `PeriLab.exe`               | 895 MB              | most of 228 MB | only with changes to the PeriLab build        |
| Julia's compiler (`libjulia-codegen`, `libLLVM`)      | 205 MB              | 56 MB          | no, licensed modules are compiled at run time |

Without a code signing certificate, Windows warns about an unknown publisher at installation, and company PCs may block
it. The first releases can go without; companies need it.

### Versions

`versions.json` names one PeriHub and one PeriLab release. CI builds from exactly those. Until both have a release that
works here, it names commits and a PeriLab test build. A scheduled job opens a pull
request when either has a new release, and the tests below decide whether it can be merged.

## Changes in the other repos

**PeriHub**

- Desktop flag in `GET /config/public`; hides login, signup, logout, teams, admin page, API keys and usage.
- Folders for simulations and own models from the environment (both are fixed inside the program folder today).
- `solver_backend.py` links result files with symlinks, which need admin rights or developer mode on Windows: use hard
  links there, and copies if that fails.
- `python-magic` needs a library that Windows doesn't have: a replacement for the upload check.
- Token for the local PeriLab API. `LICENSE.md` says the solver runs "in its own container": add the desktop app.

**PeriLab**

- Health check without `os.statvfs`, which doesn't exist on Windows. Version file path from the environment.
- `PERILAB_API_TOKEN`, see above.
- Cancelling a job must end all MPI ranks on Windows, not only `mpiexec`.
- The job API (`app/`) in the Windows zip, or taken from the release tag.

## Tested so far (PeriLab test builds, 2026-12-16)

- 3.1.0's Windows zip only starts on the processor type it was built on. Fixed on `main`.
- One core: works on an Intel laptop and on GitHub's Windows runner.
- Two cores: works, also without Microsoft MPI installed (merging the result files is fixed on `main`).
- The app (`test/app.js`) on an Intel laptop with Windows and on Linux: opens without a login, Dogbone on one and two
  cores, results, cancelling, closing during a run, and no process left. On Windows also after a crash. The data folder had a space and an umlaut in its name: result files
  below such a path needed a fix in PeriHub. Characters outside the Windows code page (Chinese on a German Windows)
  still fail.

PeriHub Desktop therefore needs PeriLab 3.1.1 or newer, and a PeriHub release after 4.0.0.

## Order of work

1. **Both Python programs run on Windows without Electron**, with the changes above. This is where surprises are most
   likely, so it comes first.
2. **Electron window** that starts, protects and stops them. Closing during a run asks whether to stop it; the tray
   follows in step 4.
3. **Installer** built by CI, tested on a clean Windows PC without Docker, Python or Microsoft MPI.
4. **Settings, tray and updates.**

Each step ends with the same check on Windows: create the Dogbone, run it on one and two cores, see the result, cancel
a run, and find no process left after closing. From step 3 on, CI does this with the installed app.

## Left to the builder

Port selection, the look of the start screen, the upload check's replacement, where logs are shown, Python packaging
(a plain Python folder is expected to be enough, since own models install packages with pip).
