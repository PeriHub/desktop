# Changelog

Changes of the app itself. What is new in [PeriHub](https://github.com/PeriHub/PeriHub/blob/main/CHANGELOG.md) and
[PeriLab](https://github.com/PeriHub/PeriLab.jl/blob/main/CHANGELOG.md) is in their changelogs.

## [Unreleased]

### Changed

- Loading screen: the logo is a sharp vector graphic, and a line says that the cracks are a peridynamic simulation

### Fixed

- Loading screen: the cracks and the progress could be far too fast, e.g. after a quick start
- Loading screen: with Windows' animation effects off, the cracks were complete from the start; now the logo stays whole
- "Check for updates" no longer blames the connection if a new version isn't published yet

## [1.0.0-beta.1] - 2026-12-17

With PeriHub 4.0.0 and PeriLab 3.1.1.

### Added

- PeriHub and the PeriLab solver as one Windows app, installed without admin rights, without Docker or a server
- Settings for the data folder, the cores of a simulation, the license and an external PeriLab
- Simulations can go on in the background while the window is closed
- Updates: offered at the start and in the settings, only the changed parts are downloaded
- `THIRD_PARTY.md`: licenses and source code of all included software
- Loading screen with a PeriLab simulation: cracks grow around PeriHub's logo
