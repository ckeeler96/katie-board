import os
from contextlib import asynccontextmanager
from zoneinfo import available_timezones
from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.responses import RedirectResponse
from pydantic import AfterValidator

from . import auth, backup, bible, db, events, travel
from .common import Body, Title, save_setting, setting, today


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
            try:
                save_setting(conn, "timezone", _timezone(os.environ.get("TIMEZONE", "")))
            except ValueError as error:
                raise SystemExit(f"TIMEZONE in the .env file: {error}")
    travel.airports()  # load now so the first request is fast
    yield


app = FastAPI(title="Katie Board", lifespan=lifespan)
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


@app.get("/", include_in_schema=False)
def home():
    return RedirectResponse("/docs")  # until the front end exists
