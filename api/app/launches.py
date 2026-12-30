"""The next SpaceX launches, from Launch Library 2 by The Space Devs (free, 15 requests an hour).

Only a plain question for the public schedule goes out, never anything about the board or its owner.
Pages always get an answer at once: fetching happens in the background, at most twice an hour.
"""
import logging
import os
import threading
import time
from datetime import datetime, timedelta

import httpx
from fastapi import APIRouter

from .common import utcnow

URL = "https://ll.thespacedevs.com/2.3.0/launches/upcoming/"
CHECK_SECONDS = 30 * 60
GONE_AFTER = timedelta(minutes=30)  # how long a launch stays up once its time has passed
EXACT = {"Second", "Minute", "Hour"}
DAY = {"Day", "Morning", "Afternoon"}

log = logging.getLogger("uvicorn.error")
router = APIRouter(prefix="/api", tags=["launches"])
_lock = threading.Lock()
_state: dict = {"launches": [], "tried": None}


def enabled() -> bool:
    return os.environ.get("LAUNCHES", "true").lower() == "true"


def _parse(launch: dict) -> dict:
    precision = (launch.get("net_precision") or {}).get("name")
    rocket, _, name = launch["name"].partition(" | ")
    pad = launch.get("pad") or {}
    datetime.fromisoformat(launch["net"])  # refuses a date the page couldn't show
    return {
        "id": str(launch["id"]),
        "mission": (launch.get("mission") or {}).get("name") or name or rocket,
        "rocket": ((launch.get("rocket") or {}).get("configuration") or {}).get("name") or rocket,
        "place": ((pad.get("location") or {}).get("name") or "").removesuffix(", USA"),
        "at": launch["net"],
        # How far the time can be trusted: count down only to a real one.
        "known_to": "minute" if precision in EXACT else "day" if precision in DAY else "month",
    }


def _fetch() -> None:
    try:
        response = httpx.get(URL, params={"lsp__name": "SpaceX", "limit": 5}, timeout=15,
                             headers={"User-Agent": "personal-dashboard"})
        response.raise_for_status()
        _state["launches"] = [_parse(r) for r in response.json()["results"]]
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError) as error:
        log.warning("Launch schedule lookup failed: %r", error)  # keep showing the last good one
    finally:
        _lock.release()


@router.get("/launches")
def next_launch():
    now = time.monotonic()
    stale = _state["tried"] is None or now - _state["tried"] > CHECK_SECONDS
    if enabled() and stale and _lock.acquire(blocking=False):
        _state["tried"] = now
        threading.Thread(target=_fetch, daemon=True).start()
    coming = [x for x in _state["launches"] if x["known_to"] != "minute"
              or datetime.fromisoformat(x["at"]) + GONE_AFTER > utcnow()]
    if not enabled():
        coming = []
    return {"next": coming[0] if coming else None, "coming": coming, "checking": _lock.locked()}
