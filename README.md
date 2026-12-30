# PeriHub Desktop

[PeriHub](https://github.com/PeriHub/PeriHub) as a Windows app, with the
[PeriLab](https://github.com/PeriHub/PeriLab.jl) solver included: no Docker, no server.

Download `PeriHub-Setup-<version>.exe` from the [latest release](https://github.com/PeriHub/desktop/releases/latest) and
start it. It needs no admin rights, and the app offers new versions itself.

## Development

```
npm install
npm start      # opens the app
npm test       # opens it, runs a model from start to finish, closes it during a run
```

Both need a `parts/` folder (copies or links), which the installer will bring along:

| Folder          | Content                                                              |
| --------------- | -------------------------------------------------------------------- |
| `parts/perihub` | PeriHub's `backend/`, with the built web interface as `dist/`        |
| `parts/perilab` | `app/` and `Project.toml` of PeriLab.jl                              |
| `parts/solver`  | PeriLab's release for this system (`bin/`, `share/`)                 |
| `parts/python`  | Python 3.11 with PeriHub's `requirements.txt` and `python-multipart` |
| `parts/server`  | `server/` of this repo                                               |

The installer is built by GitHub ([installer.yml](.github/workflows/installer.yml)) from the versions in `versions.json`.

## Trying it

Every run of that workflow keeps its installer for 14 days: open the newest successful
[run](https://github.com/PeriHub/desktop/actions/workflows/installer.yml), download `PeriHub-Setup` at the bottom of the
page, unzip it and start `PeriHub-Setup-<version>.exe`.

## Release

The app has its own version number. It is released after PeriLab and PeriHub, and only with released versions of them:

1. `versions.json`: the tags of PeriHub and PeriLab, such as `v4.0.0`.
2. `CHANGELOG.md`: rename "Unreleased" to `[1.2.3] - <date>`, and name the PeriHub and PeriLab versions if they changed.
3. For a new major version of PeriHub or PeriLab: `tools/third_party.py` (see its first lines) writes the licenses,
   `THIRD_PARTY.md` and `licenses/`.
4. `npm version 1.2.3 --no-git-tag-version`, commit, push, wait for the workflow.
5. `git tag v1.2.3` and push the tag. GitHub checks 1 to 4, builds, tests and makes a draft release.
6. Publish the draft. From then on every installed app offers the version.

Versions like `1.2.3-beta.1` become pre-releases. Only apps that are a beta version themselves are offered these; they
also get the final version. A broken release is not deleted but followed by a fixed one, as apps never go back.

## License

Sustainable Use License, as PeriHub: see [LICENSE.md](LICENSE.md). Included software keeps its own licenses, among them the GPL for
parts of the solver: see [THIRD_PARTY.md](THIRD_PARTY.md).
