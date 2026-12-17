# PeriHub Desktop

[PeriHub](https://github.com/PeriHub/PeriHub) as a Windows app, with the
[PeriLab](https://github.com/PeriHub/PeriLab.jl) solver included: no Docker, no server.

Nothing to install yet. See the [design](docs/design.md).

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

To release, raise `version` in `package.json` and push the tag `v<version>`. GitHub then makes a draft release. Installed
apps offer the new version once the draft is published.

## License

Sustainable Use License, as PeriHub: see [LICENSE.md](LICENSE.md).
