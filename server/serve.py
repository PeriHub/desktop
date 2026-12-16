"""Starts one of the app's two servers, on 127.0.0.1 only.

    python serve.py perihub <folder> <port>    PeriHub: the API at /api, the built web interface at / (no nginx)
    python serve.py perilab <folder> <port>    PeriLab's job API, which runs the simulations

The PeriHub folder holds its app/, alembic/ and alembic.ini (its backend folder) and dist/ (its built web interface),
the PeriLab folder holds its app/. Settings come from their usual environment variables.
"""

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from alembic import command
from alembic.config import Config
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

ACCOUNT = "desktop"  # id of the only account, also the name of its folder below SIMULATIONS_DIR


def end_children_with_me() -> None:
    """Windows: puts this process into a job object, so that Windows ends everything it started (mpiexec, all solver
    processes) when it ends, also after a crash. Without it they would keep running."""
    if os.name != "nt":
        return  # only for development: the app ends the process group there
    import ctypes
    from ctypes import wintypes

    class BasicLimits(ctypes.Structure):
        _fields_ = [
            ("PerProcessUserTimeLimit", ctypes.c_int64),
            ("PerJobUserTimeLimit", ctypes.c_int64),
            ("LimitFlags", wintypes.DWORD),
            ("MinimumWorkingSetSize", ctypes.c_size_t),
            ("MaximumWorkingSetSize", ctypes.c_size_t),
            ("ActiveProcessLimit", wintypes.DWORD),
            ("Affinity", ctypes.c_size_t),
            ("PriorityClass", wintypes.DWORD),
            ("SchedulingClass", wintypes.DWORD),
        ]

    class ExtendedLimits(ctypes.Structure):
        _fields_ = [
            ("Basic", BasicLimits),
            ("IoInfo", ctypes.c_uint64 * 6),
            ("ProcessMemoryLimit", ctypes.c_size_t),
            ("JobMemoryLimit", ctypes.c_size_t),
            ("PeakProcessMemoryUsed", ctypes.c_size_t),
            ("PeakJobMemoryUsed", ctypes.c_size_t),
        ]

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateJobObjectW.restype = wintypes.HANDLE
    kernel32.CreateJobObjectW.argtypes = [wintypes.LPVOID, wintypes.LPCWSTR]
    kernel32.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID, wintypes.DWORD]
    kernel32.GetCurrentProcess.restype = wintypes.HANDLE
    kernel32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]

    limits = ExtendedLimits()
    limits.Basic.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    # Never closed here: Windows closes the handle, the only one, when this process ends.
    job = kernel32.CreateJobObjectW(None, None)
    if not (
        job
        and kernel32.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits))  # 9: extended limits
        and kernel32.AssignProcessToJobObject(job, kernel32.GetCurrentProcess())
    ):
        raise ctypes.WinError(ctypes.get_last_error())


def create_account() -> None:
    """The one local account. It has no password: the app signs its session itself with SESSION_SECRET. An admin, so
    that own models work. The fixed id keeps the models in Documents reachable if the database is ever lost."""
    from app.db.base import SessionLocal
    from app.db.models import User
    from app.routers.auth import _get_or_create_default_org

    with SessionLocal() as db:
        if db.get(User, ACCOUNT) is None:
            db.add(User(id=ACCOUNT, display_name="Desktop", role="admin", org_id=_get_or_create_default_org(db).id))
            db.commit()


def perihub(root: Path) -> FastAPI:
    os.chdir(root / "app")  # PeriHub opens assets/ and Publications/ relative to it
    command.upgrade(Config(root / "alembic.ini"), "head")
    from app.main import app

    create_account()

    @asynccontextmanager
    async def lifespan(_):
        async with app.router.lifespan_context(app):  # mounted apps don't get their own
            yield

    site = FastAPI(lifespan=lifespan, openapi_url=None)
    site.mount("/api", app)
    dist = (root / "dist").resolve()

    @site.get("/{path:path}")
    def web(path: str):
        file = (dist / path).resolve()
        if not file.is_relative_to(dist):
            raise HTTPException(404)
        return FileResponse(file if file.is_file() else dist / "index.html")  # the web interface does the routing

    return site


def perilab(root: Path) -> FastAPI:
    end_children_with_me()
    os.chdir(root)
    from app.main import app

    return app


if __name__ == "__main__":
    server, folder, port = (
        {"perihub": perihub, "perilab": perilab}[sys.argv[1]],
        Path(sys.argv[2]).resolve(),
        sys.argv[3],
    )
    sys.path[0] = str(folder)  # both servers are a package named app
    uvicorn.run(server(folder), host="127.0.0.1", port=int(port), access_log=False)
