from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated
from zoneinfo import available_timezones

from fastapi import Depends, FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import AfterValidator

from . import auth, backup, bible, db, events, travel
from .common import Body, Title, save_setting, setting, today


SITE = Path(__file__).parent.parent / "web" / "dist"


def _timezone(name: str) -> str:
    if name not in available_timezones():
        raise ValueError(f"Unknown time zone: {name!r}. Example: America/New_York")
    return name


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.migrate()
    auth.init()
    with db.tx() as conn:
        if setting(conn, "timezone") is None:
            # Starting values only: the laptop's browser keeps the time zone current from here on.
            save_setting(conn, "timezone", "America/New_York")
            save_setting(conn, "display_name", "Katie")
    travel.airports()  # load now so the first request is fast
    yield


# The built-in API docs page is off because it loads scripts from an outside site.
app = FastAPI(title="Katie Board", lifespan=lifespan, openapi_url=None)


@app.middleware("http")
async def keep_data_in(request, call_next):
    """Browsers refuse to let the page load from, or send anything to, any other server."""
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none';"
        " base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
for module in (events, bible, travel, backup):
    app.include_router(module.router, dependencies=[Depends(auth.require_login)])


class Settings(Body):
    display_name: Title | None = None
    timezone: Annotated[str, AfterValidator(_timezone)] | None = None


def _settings(conn) -> dict:
    return {"display_name": setting(conn, "display_name"), "timezone": setting(conn, "timezone"), "today": today(conn)}


@app.get("/api/settings", tags=["settings"], dependencies=[Depends(auth.require_login)])
def get_settings():
    with db.tx(write=False) as conn:
        return _settings(conn)


@app.patch("/api/settings", tags=["settings"], dependencies=[Depends(auth.require_login)])
def change_settings(body: Settings):
    with db.tx() as conn:
        for key, value in body.model_dump(exclude_none=True).items():
            save_setting(conn, key, value)
        return _settings(conn)


@app.get("/api/health", tags=["settings"])
def health():
    with db.tx(write=False) as conn:
        conn.execute("SELECT 1 FROM settings")
    return {"ok": True}


class Site(StaticFiles):
    """The built front end. index.html is always re-checked so updates show up right away."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if not path.startswith("assets"):
            response.headers["Cache-Control"] = "no-cache"
        return response


if SITE.is_dir():  # absent when only the backend is being developed
    app.mount("/", Site(directory=SITE, html=True))
