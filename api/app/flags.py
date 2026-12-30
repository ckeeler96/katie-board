"""The flag hunt. Every surprise on the board hides a flag, and this is where they're kept.

Names stay here until they're captured, so looking through the page's own code gives nothing away.
Reading this file does. If you're here for that, Katie: respect, but it still counts as a write-up.
"""
import json
import posixpath
from typing import NamedTuple

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse

from . import db
from .common import save_setting, setting

router = APIRouter(prefix="/api/flags", tags=["flags"])

# Shown once every flag but the bonus ones is captured.
FINAL_MESSAGE = "You found everything there was to find. The whole board is yours now, and so is Mochi."


class Flag(NamedTuple):
    name: str
    hint: str
    bonus: bool = False


FLAGS = {
    "pet": Flag("purrrr", "Someone gray would like some attention."),
    "pleasure": Flag("my_pleasure", "One pet is nice. Keep going until she's polite about it."),
    "dressed": Flag("dress_code", "She has a look for every page. Compliment one."),
    "weather": Flag("feels_like_fashion", "She dresses for the sky, in any town you like."),
    "nap": Flag("do_not_disturb", "Let sleeping cats lie. Or don't."),
    "cross": Flag("be_still", "She has a quiet place to sit. Join her."),
    "peek": Flag("insider_threat", "Somebody is watching you change your settings."),
    "rocket": Flag("the_falcon_has_landed", "T-minus one tap."),
    "liftoff": Flag("mission_accomplished", "Finish every habit, or a whole focus session. Then look up."),
    "concorde": Flag("mach_2_and_fabulous", "The fastest thing on Home. Catch it."),
    "globe": Flag("window_seat", "Put a flight on the globe and watch it all the way there."),
    "supersonic": Flag("back_by_lunch", "Look up a long flight, and see how fast it used to be."),
    "wrapped": Flag("roll_credits", "Every year gets a film. Stay to the very end."),
    "sky": Flag("follow_the_light", "It crosses Home all day, and has a colleague on the night shift."),
    "hearts": Flag("small_victories", "Get one thing done. Any thing."),
    "sunday": Flag("closed_on_sunday", "Someone doesn't work Sundays. Try to eat there anyway."),
    "sign": Flag("eat_mor_chikin", "The cows had a point. Plan a dinner they'd approve of."),
    "pour": Flag("the_good_stuff", "Bring home the right groceries. It comes by the jug."),
    "glass": Flag("hydration_escalation", "Drink all your water, and get something better."),
    "traversal": Flag("dot_dot_slash", "Somebody left a folder open. The good part is outside it."),
    "steps": Flag("measured_in_falcons", "Wear the ring. Go for a walk. Check the units.", bonus=True),
    "sleep": Flag("perfect_score", "Someone sleeps better than your ring says you do. Wake her.", bonus=True),
}


def _found(conn) -> list[str]:
    return [f for f in json.loads(setting(conn, "flags") or "[]") if f in FLAGS]


def _board(found: list[str]) -> dict:
    complete = all(key in found or flag.bonus for key, flag in FLAGS.items())
    return {
        "found": len(found), "total": len(FLAGS), "complete": complete,
        "message": FINAL_MESSAGE if complete else None,
        "flags": [{"flag": f"KATIE{{{flag.name}}}" if key in found else None, "hint": flag.hint, "bonus": flag.bonus}
                  for key, flag in FLAGS.items()],
    }


@router.get("")
def scoreboard():
    with db.tx(write=False) as conn:
        return _board(_found(conn))


@router.post("/{key}")
def capture(key: str):
    """Counts once, however often she sets it off. `captured` is the flag if it's a new one."""
    if key not in FLAGS:
        raise HTTPException(404, "No such flag. Nice try, though.")
    with db.tx() as conn:
        found = _found(conn)
        before = _board(found)
        if key in found:
            return {"captured": None, "rooted": False, "board": before}
        save_setting(conn, "flags", json.dumps([*found, key]))
        after = _board([*found, key])
    return {"captured": f"KATIE{{{FLAGS[key].name}}}", "rooted": after["complete"] and not before["complete"], "board": after}


# ---------- The hidden directory ----------

secret = APIRouter(tags=["flags"])  # behind the login
public = APIRouter(tags=["flags"])

HERE = "/srv/.mochi"
# The whole of the "server" that ?file= can wander around in. It is only this table: no real file is ever opened.
FILES = {
    f"{HERE}/naps.log": """\
09:00  nap started
09:01  nap interrupted (bird)
09:02  nap resumed
13:30  lunch
13:31  nap started
17:45  nap ended, no survivors
""",
    f"{HERE}/treats.txt": """\
salmon      yes
chicken     yes, any day but Sunday
sweet tea   smells interesting, not allowed
vegetables  who put this here
""",
    f"{HERE}/todo.txt": """\
[x] nap
[ ] move root.txt out of my home folder before somebody finds it
[ ] stop trusting ?file=
[x] nap again
""",
    "/etc/passwd": """\
root:x:0:0:Root Cat:/root:/bin/purr
mochi:x:1000:1000:Mochi:/srv/.mochi:/bin/meow
katie:x:1001:1001:Staff:/home/katie:/bin/pet
""",
    "/etc/shadow": "Permission denied. Nice instinct, though.\n",
    "/home/katie/user.txt": "Warm. You're looking for the other one.\n",
}
ROOT_FILE = "/root/root.txt"


def _hunting() -> bool:
    """Nothing here admits to existing before the first flag."""
    with db.tx(write=False) as conn:
        return bool(_found(conn))


@public.get("/robots.txt", response_class=PlainTextResponse)
def robots():
    return "User-agent: *\nDisallow: /\n" + ("Disallow: /.mochi/\n" if _hunting() else "")


def hidden() -> None:
    """Checked before the login, so a scan can't tell there's anything here until the first flag."""
    if not _hunting():
        raise HTTPException(404, "Not Found")


def _index(where: str, rows: list[tuple[str, str, int | str]]) -> HTMLResponse:
    lines = "".join(f'<tr><td><a href="{link}">{name}</a></td><td>{size}</td></tr>' for name, link, size in rows)
    return HTMLResponse(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Index of {where}</title>
<meta name="viewport" content="width=device-width"><style>body{{background:#111927;color:#e4ecf9;font:16px/1.7 ui-monospace,Menlo,monospace;padding:24px}}
a{{color:#9fef00}}td{{padding-right:48px}}address{{margin-top:24px;color:#a4b1cd}}</style></head><body><h1>Index of {where}</h1><hr>
<table>{lines}</table><hr><address>Meowpache/9.0 (Mochi) Server at localhost Port 8080</address></body></html>""")


# A name that's in dirb's usual word list, since /.mochi/ isn't.
@secret.get("/backup")
@secret.get("/backup/")
def backup():
    return _index("/backup", [("../", "/", "-"), (".mochi/", "/.mochi/", "-")])


@secret.get("/.mochi/flags")
@secret.get("/.mochi/flags/")
def to_scoreboard():
    return RedirectResponse("/#.mochi/flags", 302)


@secret.get("/.mochi")
@secret.get("/.mochi/")
def directory(file: str | None = None):
    if file is None:
        return _index("/.mochi", [
            ("../", "/", "-"), ("flags/", "/.mochi/flags/", "-"),
            *((posixpath.basename(p), f"/.mochi/?file={posixpath.basename(p)}", len(text))
              for p, text in sorted(FILES.items()) if posixpath.dirname(p) == HERE)])
    path = posixpath.normpath(posixpath.join(HERE, file))
    path = "/" + path.lstrip("/")
    if path == ROOT_FILE:
        # The board's own popup can't reach this page, so the file says it.
        result = capture("traversal")
        board = result["board"]
        text = (f"KATIE{{{FLAGS['traversal'].name}}}\n\n{board['found']}/{board['total']}\n"
                "Filed under: improper limitation of a pathname to a litter box (CWE-22).\n")
        if result["rooted"]:
            text += "\nYou have root. Something is waiting in /.mochi/flags/\n"
        return PlainTextResponse(text)
    if path in FILES:
        return PlainTextResponse(FILES[path])
    return PlainTextResponse(f"cat: {path}: No such file or directory\n", 404)
