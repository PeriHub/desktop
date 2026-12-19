"""Writes THIRD_PARTY.md and licenses/ for the versions in versions.json. Run it for each release (Python 3.11+):

    python3 tools/third_party.py <unpacked PeriLab.zip>/build <PeriLab.jl> <PeriHub>

It needs the Julia packages of PeriLab in ~/.julia (with the Manifest.toml in <PeriLab.jl>) and `npm ci` in <PeriHub>.
Stops if the release has a library it doesn't know.
"""

import json
import re
import sys
import tomllib
import urllib.request
from pathlib import Path

# Anything with more conditions than keeping the notice; the license texts decide, this is the overview.
COPYLEFT = {
    "cddlib": "GPL-2.0-or-later",
    "gmsh": "GPL-2.0-or-later with an exception for METIS, OpenCASCADE and others",
    "LinearElasticity": "GPL-3.0",
    "Cairo": "LGPL-2.1 or MPL-1.1",
    "FLTK": "LGPL-2.0 with an exception for static linking",
    "GettextRuntime": "LGPL-2.1-or-later, programs GPL-3.0-or-later",
    "Glib": "LGPL-2.1-or-later",
    "Libiconv": "LGPL-2.1-or-later, program GPL-3.0-or-later",
    "MMG": "LGPL-3.0-or-later",
    "OCCT": "LGPL-2.1 with the Open CASCADE exception",
    "SCOTCH": "CeCILL-C",
    "Lz4": "BSD-2-Clause, programs GPL-2.0-or-later",
    "XZ": "0BSD, some scripts GPL-2.0-or-later",
    "MicrosoftMPI": "Microsoft's license terms, free to redistribute, no source code",
}
MORE_SOURCES = {  # for packages that don't name them
    "Libiconv": ["https://ftp.gnu.org/pub/gnu/libiconv/libiconv-1.18.tar.gz"],
    "Bzip2": ["https://sourceware.org/pub/bzip2/bzip2-1.0.8.tar.gz"],
}
TEXTS = re.compile(r"(licen[cs]e|copying|copyright|notice)", re.I)
root = Path(__file__).parent.parent
solver, perilab, perihub = map(Path, sys.argv[1:4])
packages = Path.home() / ".julia/packages"


def fetch(url):
    with urllib.request.urlopen(url) as answer:
        return answer.read().decode()


def texts(folder):
    files = sorted(f for f in folder.iterdir() if f.is_file() and TEXTS.match(f.name) and f.suffix != ".js")
    return "\n\n".join(f.read_text(errors="replace").strip() for f in files)


def write(name, parts):
    """parts: title -> license text"""
    missing = [title for title, text in parts.items() if not text]
    if missing:
        print(f"{name}: no license text in {', '.join(missing)}")
    blocks = [f"{'=' * 80}\n{title}\n{'=' * 80}\n\n{text or '(the package has no license file)'}\n" for title, text in parts.items()]
    (root / "licenses").mkdir(exist_ok=True)
    (root / "licenses" / name).write_text("\n".join(blocks))


# libraries of the solver: the folder's name is the hash in the Artifacts.toml of the package it comes from
known = {}
for file in packages.glob("*_jll/*/Artifacts.toml"):
    for found in re.findall(r'git-tree-sha1 = "(\w+)"', file.read_text()):
        known[found] = file.parent
rows = []
for folder in (solver / "share/julia/artifacts").iterdir():
    if folder.name not in known:
        sys.exit(f"{folder} is of no package in {packages}")
    package = known[folder.name]
    name = package.parent.name.removesuffix("_jll")
    version = tomllib.loads((package / "Project.toml").read_text())["version"].split("+")[0]
    readme = (package / "README.md").read_text()
    recipe = re.search(r"https://github.com/JuliaPackaging/Yggdrasil/blob/\S+?build_tarballs.jl", readme)
    sources = re.findall(r"^\* (?:compressed archive|git repository|file): (\S+)(?: \((?:tag: `[^`]+`, )?revision: `(\w+)`\))?", readme, re.M)
    sources += [(url, "") for url in re.findall(r"^ - \[(\S+)\]\(\S+\) \(treehash", readme, re.M)]  # BinaryBuilder2
    links = [url.removesuffix(".git") + (f"/{'tree' if 'github.com' in url else '-/tree'}/{commit}" if commit else "") for url, commit in sources]
    links = links or MORE_SOURCES.get(name, [])
    if not links:
        print(f"{name}: no source found")
    if name != "Zstd" and not any(folder.glob("share/licenses/*/*")):
        print(f"{name}: no license text in the solver")
    links = [f"[{'download' if name == 'MicrosoftMPI' else 'source'}]({link})" for link in links] + ([f"[build script]({recipe[0]})"] if recipe else [])
    rows.append((name not in COPYLEFT, name.lower(), f"| {name} {version} | {COPYLEFT.get(name, 'permissive')} | {', '.join(links)} |"))
rows = [row for *_, row in sorted(rows)]

# packages compiled into PeriLab.exe, and Julia itself
manifest = tomllib.loads((perilab / "Manifest.toml").read_text())
julia = manifest["julia_version"]
suitesparse = tomllib.loads(
    next(Path.home().glob(f".julia/juliaup/julia-{julia}*/share/julia/stdlib/*/SuiteSparse_jll/Project.toml")).read_text()
)["version"].split("+")[0]
raw = "https://raw.githubusercontent.com"
parts = {
    f"Julia {julia}": fetch(f"{raw}/JuliaLang/julia/v{julia}/LICENSE.md"),
    f"Libraries of Julia {julia}": fetch(f"{raw}/JuliaLang/julia/v{julia}/THIRDPARTY.md"),
    "Zstd": fetch(f"{raw}/facebook/zstd/v1.6.0/LICENSE"),  # its package has none
    f"SuiteSparse {suitesparse}": fetch(f"{raw}/DrTimothyAldenDavis/SuiteSparse/v{suitesparse}/LICENSE.txt"),
}
for name, (entry, *_) in sorted(manifest["deps"].items()):
    if name.endswith("_jll") or "git-tree-sha1" not in entry:  # in the table, or part of Julia
        continue
    versions = [p.parent for p in (packages / name).glob("*/Project.toml") if f'version = "{entry["version"]}"' in p.read_text()]
    if not versions:
        sys.exit(f"{name} {entry['version']} is not in {packages}")
    parts[f"{name} {entry['version']}"] = texts(versions[0])
write("perilab.txt", parts)

# packages in PeriHub's web interface
lock = json.loads((perihub / "package-lock.json").read_text())["packages"]
built_in = ("svelte", "@sveltejs/kit", "tailwindcss", "tw-animate-css")  # development packages with code in the result
parts = {}
for path, entry in sorted(lock.items()):
    name = path.removeprefix("node_modules/")
    if path and (not entry.get("dev") or name in built_in) and (perihub / path).is_dir():
        title = f"{path.split('node_modules/')[-1]} {entry['version']} ({entry.get('license', 'see text')})"
        parts[title] = texts(perihub / path)
write("perihub-web.txt", parts)

versions = json.loads((root / "versions.json").read_text())
newline = "\n"
(root / "THIRD_PARTY.md").write_text(
    f"""# Third-party software

<!-- Written by tools/third_party.py -->

PeriHub Desktop with PeriHub {versions["perihub"]} and PeriLab {versions["perilab"]} contains the software below. Each part
keeps its own license. PeriHub and the PeriLab solver are separate programs; PeriHub starts the solver and talks to it over
HTTP. Paths are those in the app's folder `resources`.

| Part | License | License texts |
| --- | --- | --- |
| PeriHub and this app | Sustainable Use License, `ee` folders: PeriHub Enterprise License | `LICENSE.md`, `perihub/` |
| PeriLab ([source](https://github.com/PeriHub/PeriLab.jl/tree/{versions["perilab"]})) | BSD-3-Clause | `perilab/LICENSE.md` |
| Libraries of the solver | see below | `solver/share/julia/artifacts/*/share/licenses/` |
| Julia and its packages in the solver | mostly MIT, see below | `licenses/perilab.txt` |
| Packages of the web interface | MIT, ISC, BSD, Apache-2.0, OFL-1.1 | `licenses/perihub-web.txt` |
| Python and its packages | PSF-2.0, mostly MIT, BSD, Apache-2.0; paramiko, psycopg: LGPL | `python/LICENSE.txt`, `python/Lib/site-packages/*.dist-info/` |
| Electron and Chromium | MIT, BSD and others | `LICENSE.electron.txt`, `LICENSES.chromium.html`, next to `resources` |

## The solver and the GPL

The compiled solver (`solver/`) contains libraries under the GNU General Public License (GPL). PeriLab's own source code is
under the BSD-3-Clause license, but anyone who passes on the compiled solver has to follow the terms of the GPL as well. You
may replace its libraries with versions of your own.

The source code of PeriLab, the libraries and the scripts that build them is at the links on this page. If one of them
doesn't work, please open an [issue](https://github.com/PeriHub/desktop/issues).

## Libraries that come with Julia (`solver/bin`)

| Library | License | Source code |
| --- | --- | --- |
| SuiteSparse {suitesparse} | UMFPACK, SPQR, RBio: GPL-2.0-or-later; CHOLMOD: LGPL-2.1-or-later and GPL-2.0-or-later; BTF, KLU, LDL: LGPL-2.1-or-later; others BSD-3-Clause | [source](https://github.com/DrTimothyAldenDavis/SuiteSparse/tree/v{suitesparse}) |
| GMP, MPFR, libgit2 and others | LGPL-3.0-or-later, GPL-2.0 with an exception for linking, and others, see `licenses/perilab.txt` | [Julia with all libraries](https://github.com/JuliaLang/julia/releases/download/v{julia}/julia-{julia}-full.tar.gz) |
| libgcc, libgfortran, libstdc++, libgomp, libquadmath | GPL-3.0-or-later with the GCC Runtime Library Exception; libquadmath: LGPL-2.1-or-later | [source](https://gcc.gnu.org/releases.html) |

## Other libraries of the solver (`solver/share/julia/artifacts`)

| Library | License | Source code |
| --- | --- | --- |
{newline.join(rows)}
"""
)
