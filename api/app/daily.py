"""Habits, vitamins, water, mood, energy, a note for each day, and to-dos."""
import json
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import Field

from . import db
from .common import Body, Text, Title, get_or_404, save_setting, setting, today

router = APIRouter(prefix="/api", tags=["daily"])
WATER_GOAL = 8
DONE_SHOWN_FOR = timedelta(days=30)

Level = Annotated[int, Field(ge=1, le=5)]
Weekday = Annotated[int, Field(ge=0, le=6, description="0 = Monday … 6 = Sunday")]


class HabitIn(Body):
    name: Title
    kind: Literal["habit", "vitamin"] = "habit"
    weekdays: list[Weekday] = Field([], description="Empty means every day")


class Done(Body):
    done: bool


class DayChange(Body):
    """Only the fields that are sent change. Mood and energy can be cleared with null."""

    water: int = Field(0, ge=0, le=50)
    mood: Level | None = None
    energy: Level | None = None
    note: Text = ""


class WaterGoal(Body):
    glasses: int = Field(ge=1, le=30)


class TodoIn(Body):
    title: Title
    notes: Text = ""
    due: date | None = None


def _scheduled(weekdays: list[int], day: date) -> bool:
    return not weekdays or day.weekday() in weekdays


def _streak(weekdays: list[int], done: set[date], day: date) -> int:
    """Scheduled days done in a row, up to `day`. Not having done `day` itself yet doesn't end it."""
    count = 0
    earliest = min(done, default=day)
    check = day if day in done else day - timedelta(days=1)
    while check >= earliest:
        if check in done:
            count += 1
        elif _scheduled(weekdays, check):
            break
        check -= timedelta(days=1)
    return count


def _habit(row) -> dict:
    return {**dict(row), "weekdays": json.loads(row["weekdays"])}


def _habits_on(conn, day: date) -> list[dict]:
    done: dict[int, set[date]] = {}
    for r in conn.execute("SELECT * FROM habit_log WHERE day <= ?", [day.isoformat()]):
        done.setdefault(r["habit_id"], set()).add(date.fromisoformat(r["day"]))
    week = [day - timedelta(days=n) for n in range(6, -1, -1)]
    habits = []
    for row in conn.execute("SELECT * FROM habits ORDER BY id"):
        habit, days = _habit(row), done.get(row["id"], set())
        habits.append({
            **habit,
            "scheduled": _scheduled(habit["weekdays"], day),
            "done": day in days,
            "streak": _streak(habit["weekdays"], days, day),
            "week": [{"day": d, "scheduled": _scheduled(habit["weekdays"], d), "done": d in days} for d in week],
        })
    return habits


def _day(conn, day: date) -> dict:
    row = conn.execute("SELECT * FROM days WHERE day = ?", [day.isoformat()]).fetchone()
    return dict(row) if row else {"day": day.isoformat(), "water": 0, "mood": None, "energy": None, "note": ""}


def _summary(conn, day: date) -> dict:
    return {
        **_day(conn, day),
        "water_goal": int(setting(conn, "water_goal") or WATER_GOAL),
        "habits": _habits_on(conn, day),
        "recent": [{k: v for k, v in _day(conn, day - timedelta(days=n)).items() if k != "note"}
                   for n in range(6, -1, -1)],
    }


def _not_future(conn, day: date) -> None:
    if day > today(conn):
        raise HTTPException(422, "That day hasn't happened yet")


@router.get("/daily/{day}")
def get_day(day: date):
    with db.tx(write=False) as conn:
        return _summary(conn, day)


@router.patch("/daily/{day}")
def change_day(day: date, body: DayChange):
    with db.tx() as conn:
        _not_future(conn, day)
        values = _day(conn, day) | body.model_dump(exclude_unset=True)
        conn.execute("INSERT OR REPLACE INTO days VALUES (:day, :water, :mood, :energy, :note)", values)
        return _summary(conn, day)


@router.put("/water-goal", status_code=204)
def set_water_goal(body: WaterGoal):
    with db.tx() as conn:
        save_setting(conn, "water_goal", str(body.glasses))


def _habit_values(body: HabitIn) -> dict:
    # Every weekday chosen is the same as every day.
    weekdays = sorted(set(body.weekdays))
    return body.model_dump() | {"weekdays": json.dumps([] if len(weekdays) == 7 else weekdays)}


@router.post("/habits", status_code=201)
def create_habit(body: HabitIn):
    with db.tx() as conn:
        return _habit(get_or_404(conn, "habits", db.insert(conn, "habits", _habit_values(body))))


@router.put("/habits/{habit_id}")
def replace_habit(habit_id: int, body: HabitIn):
    with db.tx() as conn:
        get_or_404(conn, "habits", habit_id)
        db.update(conn, "habits", habit_id, _habit_values(body))
        return _habit(get_or_404(conn, "habits", habit_id))


@router.delete("/habits/{habit_id}", status_code=204)
def delete_habit(habit_id: int):
    """Also deletes its history."""
    with db.tx() as conn:
        get_or_404(conn, "habits", habit_id)
        conn.execute("DELETE FROM habits WHERE id = ?", [habit_id])


@router.put("/habits/{habit_id}/days/{day}", status_code=204)
def log_habit(habit_id: int, day: date, body: Done):
    with db.tx() as conn:
        get_or_404(conn, "habits", habit_id)
        _not_future(conn, day)
        if body.done:
            conn.execute("INSERT OR IGNORE INTO habit_log VALUES (?, ?)", [habit_id, day.isoformat()])
        else:
            conn.execute("DELETE FROM habit_log WHERE habit_id = ? AND day = ?", [habit_id, day.isoformat()])


# ---------- To-dos ----------


@router.get("/todos")
def list_todos():
    """Open to-dos, soonest first, then those finished in the last month, newest first."""
    with db.tx(write=False) as conn:
        still_open = conn.execute("SELECT * FROM todos WHERE done_on IS NULL ORDER BY due IS NULL, due, id").fetchall()
        done = conn.execute("SELECT * FROM todos WHERE done_on >= ? ORDER BY done_on DESC, id DESC",
                            [(today(conn) - DONE_SHOWN_FOR).isoformat()]).fetchall()
        return [dict(r) for r in still_open + done]


@router.post("/todos", status_code=201)
def create_todo(body: TodoIn):
    with db.tx() as conn:
        return dict(get_or_404(conn, "todos", db.insert(conn, "todos", body.model_dump(mode="json"))))


@router.put("/todos/{todo_id}")
def replace_todo(todo_id: int, body: TodoIn):
    with db.tx() as conn:
        get_or_404(conn, "todos", todo_id)
        db.update(conn, "todos", todo_id, body.model_dump(mode="json"))
        return dict(get_or_404(conn, "todos", todo_id))


@router.post("/todos/{todo_id}/done")
def finish_todo(todo_id: int, body: Done):
    with db.tx() as conn:
        get_or_404(conn, "todos", todo_id)
        db.update(conn, "todos", todo_id, {"done_on": today(conn).isoformat() if body.done else None})
        return dict(get_or_404(conn, "todos", todo_id))


@router.delete("/todos/{todo_id}", status_code=204)
def delete_todo(todo_id: int):
    with db.tx() as conn:
        get_or_404(conn, "todos", todo_id)
        conn.execute("DELETE FROM todos WHERE id = ?", [todo_id])


def calendar_items(conn, first: date, last: date) -> list[dict]:
    rows = conn.execute("SELECT * FROM todos WHERE due BETWEEN ? AND ?", [first.isoformat(), last.isoformat()])
    return [
        {"type": "todo", "id": r["id"], "title": r["title"], "all_day": True, "done": r["done_on"] is not None,
         "start": f"{r['due']}T00:00:00", "end": f"{r['due']}T00:00:00"}
        for r in rows
    ]
