"""The simulation behind the app's loading screen: a plate with short notches is pulled apart, and cracks grow around
PeriHub's logo, which is a tougher material.

    python tools/loading_screen.py model <PeriHubLogo2b.png of PeriHub> <folder>    writes plate.yaml and plate.txt
    PeriLab plate.yaml                                                              in that folder, takes minutes
    python tools/loading_screen.py export <folder>                                  writes src/crack-data.js
    python tools/loading_screen.py logo <PeriHubLogo2b.png of PeriHub>              writes src/logo.svg

Needs numpy, pillow, netCDF4 (export) and potracer (logo).
"""

import base64
import json
import sys
from pathlib import Path

import numpy as np

WIDTH, HEIGHT, LOGO = 256, 160, 96  # points, 1 mm apart
NOTCHES = 40
STRAIN_RATE = 25  # 1/s
LETTERS, POINT = 5, 6  # block ids; 1 to 4 are the plate, with strengths mixed at random so that cracks branch
TOUGHNESS = {1: 0.10, 2: 0.13, 3: 0.16, 4: 0.20, LETTERS: 5.0, POINT: 5.0}  # N/mm
STEPS = 250  # as in src/start.js
NEVER = 255


def model(logo: str, folder: Path) -> None:
    from PIL import Image

    rng = np.random.default_rng(4)
    image = Image.open(logo).convert("RGBA")
    image = image.resize((LOGO, round(LOGO * image.height / image.width)), Image.LANCZOS)
    red, _, blue, alpha = np.moveaxis(np.asarray(image).astype(int), 2, 0)
    bright = (red > 128) & (alpha > 128)
    rows, columns = np.mgrid[: image.height, :LOGO]
    yellow = bright & (blue < 150) & (red > 200)
    center = np.median(rows[yellow]), np.median(columns[yellow])

    block = rng.integers(1, 5, size=(HEIGHT, WIDTH))
    top, left = (HEIGHT - image.height) // 2, (WIDTH - LOGO) // 2
    part = block[top : top + image.height, left : left + LOGO]
    part[bright] = LETTERS
    part[bright & (np.hypot(rows - center[0], columns - center[1]) < LOGO * 0.1)] = POINT

    keep = np.ones((HEIGHT, WIDTH), bool)
    notches = 0
    while notches < NOTCHES:
        y, x = rng.integers(4, HEIGHT - 4), rng.integers(4, WIDTH - 4)
        if top - 6 <= y < top + image.height + 6 and left - 6 <= x < left + LOGO + 6:
            continue
        angle = rng.uniform(0, np.pi)
        for s in np.linspace(-3, 3, 13):
            keep[int(round(y + s * np.sin(angle))), int(round(x + s * np.cos(angle)))] = False
        notches += 1

    folder.mkdir(parents=True, exist_ok=True)
    rows, columns = np.nonzero(keep)
    mesh = np.column_stack([columns - WIDTH / 2 + 0.5, HEIGHT / 2 - 0.5 - rows, block[keep]])
    with open(folder / "plate.txt", "w") as file:
        file.write("header: x y block_id volume\n")
        file.writelines(f"{x:g} {y:g} {b:.0f} 1.0\n" for x, y, b in mesh)
    (folder / "plate.yaml").write_text(json.dumps(deck(), indent=2))  # JSON is YAML, too


def deck() -> dict:
    sets, conditions = {"All": "All"}, {}
    for axis, edge in (("x", WIDTH / 2 - 3), ("y", HEIGHT / 2 - 3)):
        sets |= {f"{axis} max": f"{axis} > {edge}", f"{axis} min": f"{axis} < {-edge}"}
        pull = {"Coordinate": axis, "Type": "Dirichlet", "Variable": "Displacements"}
        conditions |= {
            f"Start {axis}": {
                "Coordinate": axis,
                "Type": "Initial",
                "Variable": "Velocity",
                "Node Set": "All",
                "Value": f"{STRAIN_RATE}*{axis}",
            },
            **{
                f"Pull {axis} {end}": {**pull, "Node Set": f"{axis} {end}", "Value": f"{STRAIN_RATE}*{axis}*t"}
                for end in ("min", "max")
            },
        }
    return {
        "PeriLab": {
            "Discretization": {"Type": "Text File", "Input Mesh File": "plate.txt", "Node Sets": sets},
            "Models": {
                "Material Models": {
                    "Glass": {
                        "Material Model": "Bond-based Elastic",
                        "Symmetry": "isotropic plane stress",
                        "Young's Modulus": 65000.0,
                        "Poisson's Ratio": 1 / 3,
                    }
                },
                "Damage Models": {
                    f"Damage {b}": {"Damage Model": "Critical Energy", "Critical Value": value}
                    for b, value in TOUGHNESS.items()
                },
            },
            "Blocks": {
                f"Block {b}": {
                    "Block ID": b,
                    "Material Model": "Glass",
                    "Damage Model": f"Damage {b}",
                    "Density": 2.235e-9,
                    "Horizon": 3.015,
                }
                for b in TOUGHNESS
            },
            "Boundary Conditions": conditions,
            "Solver": {
                "Initial Time": 0.0,
                "Final Time": 1.2e-4,
                "Material Models": True,
                "Damage Models": True,
                "Verlet": {"Safety Factor": 0.8},
            },
            "Outputs": {
                "Output": {
                    "Output Filename": "plate",
                    "Output File Type": "Exodus",
                    "Number of Output Steps": 60,
                    "Output Variables": {"Damage": True, "Displacements": True},
                }
            },
        }
    }


def export(folder: Path) -> None:
    from netCDF4 import Dataset, chartostring

    with Dataset(folder / "plate.e") as result:
        names = [str(name).strip("\0 ") for name in chartostring(result["name_nod_var"][:].filled(b""))]
        damage = np.array(result[f"vals_nod_var{names.index('Damage') + 1}"][:])
        x, y = np.array(result["coordx"][:]), np.array(result["coordy"][:])
    columns, rows = (x + WIDTH / 2).astype(int), (HEIGHT / 2 - y).astype(int)
    block = np.zeros((HEIGHT, WIDTH), int)
    for mesh_x, mesh_y, b, _ in np.loadtxt(folder / "plate.txt", skiprows=1):
        block[int(HEIGHT / 2 - mesh_y), int(mesh_x + WIDTH / 2)] = b
    plate = block[rows, columns] < LETTERS
    plate_inside = plate & (np.abs(x) < WIDTH / 2 - 4) & (np.abs(y) < HEIGHT / 2 - 4)  # without the pulled rim

    def time_of(limit: float) -> np.ndarray:
        """When the damage of each point passes the limit, in output steps."""
        passed = damage > limit
        step, points = passed.argmax(0), np.arange(len(x))
        before, after = damage[np.maximum(step - 1, 0), points], damage[step, points]
        time = step - 1 + (limit - before) / np.maximum(after - before, 1e-9)
        return np.where(passed.any(0) & plate_inside, time, np.inf)

    edge, gone = time_of(0.12), time_of(0.45)
    # Most cracks grow early. Counting broken points instead of time spreads them evenly over the progress.
    order = np.sort(edge[np.isfinite(gone)])

    def grid(values: np.ndarray, empty: int) -> str:
        cells = np.full((HEIGHT, WIDTH), empty, np.uint8)
        cells[rows, columns] = values
        return base64.b64encode(cells.tobytes()).decode()

    def steps(time: np.ndarray) -> str:
        step = np.searchsorted(order, time) / len(order) * STEPS
        return grid(np.where(np.isfinite(time), step, NEVER), NEVER)

    kind = np.where(plate, 1, block[rows, columns] - LETTERS + 2)
    data = {"width": WIDTH, "height": HEIGHT, "kind": grid(kind, 0), "edge": steps(edge), "gone": steps(gone)}
    target = Path(__file__).parents[1] / "src" / "crack-data.js"
    target.write_text(f"// Written by tools/loading_screen.py\nwindow.crackData = {json.dumps(data)};\n")


def logo(png: str) -> None:
    """Traces the logo's letters into src/logo.svg; the point is a circle. Same pixels as model() takes."""
    import potrace
    from PIL import Image

    image = Image.open(png).convert("RGBA")
    scale = 4  # traced larger, for smoother edges
    big = image.resize((image.width * scale, image.height * scale), Image.LANCZOS)
    red, _, blue, alpha = np.moveaxis(np.asarray(big).astype(int), 2, 0)
    bright = (red > 128) & (alpha > 128)
    yellow = bright & (blue < 150) & (red > 200)
    rows, columns = np.nonzero(yellow)
    cy, cx, radius = rows.mean(), columns.mean(), np.sqrt(yellow.sum() / np.pi)
    every_row, every_column = np.mgrid[: big.height, : big.width]
    letters = bright & (np.hypot(every_row - cy, every_column - cx) > radius + 2 * scale)

    def point(p) -> str:
        return f"{p.x / scale:.2f},{p.y / scale:.2f}"

    d = []
    for curve in potrace.Bitmap(~letters).trace(turdsize=4 * scale**2):  # potracer traces the False pixels
        d.append(f"M{point(curve.start_point)}")
        for s in curve.segments:
            d.append(f"L{point(s.c)}L{point(s.end_point)}" if s.is_corner else f"C{point(s.c1)} {point(s.c2)} {point(s.end_point)}")
        d.append("Z")
    target = Path(__file__).parents[1] / "src" / "logo.svg"
    target.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {image.width} {image.height}">\n'
        f'<!-- Written by tools/loading_screen.py from {Path(png).name} -->\n'
        f'<path fill="#ffffff" fill-rule="evenodd" d="{"".join(d)}"/>\n'
        f'<circle fill="#fce674" cx="{cx / scale:.2f}" cy="{cy / scale:.2f}" r="{radius / scale:.2f}"/>\n</svg>\n'
    )


if __name__ == "__main__":
    if sys.argv[1] == "model":
        model(sys.argv[2], Path(sys.argv[3]))
    elif sys.argv[1] == "logo":
        logo(sys.argv[2])
    else:
        export(Path(sys.argv[2]))
