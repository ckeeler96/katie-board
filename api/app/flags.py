"""The flag hunt. Every surprise on the board hides a flag, and this is where they're kept.

Names stay here until they're captured, so looking through the page's own code gives nothing away.
Reading this file does. If you're here for that, Katie: respect, but it still counts as a write-up.
"""
import json
from typing import NamedTuple

from fastapi import APIRouter, HTTPException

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
