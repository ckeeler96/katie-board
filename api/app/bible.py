"""Bible-in-a-year plans, single-book studies, progress and notes."""
from datetime import date, timedelta
from itertools import groupby
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import AfterValidator, Field, model_validator

from . import db
from .bible_data import BOOKS, NEW_TESTAMENT, OLD_TESTAMENT, chapters, label
from .common import Body, Text, Title, get_or_404, today, utcnow

router = APIRouter(prefix="/api/bible", tags=["bible"])
YEAR_DAYS = 365


def _known_book(name: str) -> str:
    if name not in BOOKS:
        raise ValueError(f"Unknown book: {name}")
    return name


Book = Annotated[str, AfterValidator(_known_book)]


def spread(items: list, days: int) -> list[tuple[int, object]]:
    """Divide items over days as evenly as possible, keeping their order."""
    return [(i * days // len(items), item) for i, item in enumerate(items)]


class YearPlan(Body):
    name: Title = "Bible in a year"
    start_date: date
    reading_order: Literal["canonical", "mixed", "custom"] = Field(
        "canonical",
        description="canonical: Genesis to Revelation. mixed: Old Testament daily, with New Testament most days."
        " custom: pick which book comes next.",
    )
    first_books: list[Book] = Field([], description="custom only: books to start with; the rest follow in Bible order")

    @model_validator(mode="after")
    def check_first_books(self):
        if self.first_books and self.reading_order != "custom":
            raise ValueError("Choosing the first books needs the custom order")
        if len(set(self.first_books)) != len(self.first_books):
            raise ValueError("Each book can be listed once")
        return self


class BookPlan(Body):
    name: Title | None = None
    books: list[Book] = Field(min_length=1, max_length=66)
    start_date: date
    chapters_per_day: int | None = Field(None, ge=1, le=50, description="Leave out to study at your own pace")

    @model_validator(mode="after")
    def no_repeats(self):
        if len(set(self.books)) != len(self.books):
            raise ValueError("Each book can be listed once")
        return self


class BookOrder(Body):
    books: list[Book] = Field(min_length=1, max_length=66, description="Every unfinished book, in the new order")


class PlanChange(Body):
    name: Title | None = None
    archived: bool | None = None


class Mark(Body):
    reading_ids: list[int] = Field(min_length=1, max_length=1189)
    read: bool = True
    read_on: date | None = Field(None, description="Defaults to today; use it to record earlier reading")


class Reschedule(Body):
    end_date: date | None = Field(None, description="Defaults to the plan's current end date")


class NoteIn(Body):
    book: Book
    chapter: int | None = Field(None, ge=1, description="Leave out for a note about the whole book")
    body: Annotated[Text, Field(min_length=1)]

    @model_validator(mode="after")
    def chapter_exists(self):
        if self.chapter and self.chapter > BOOKS[self.book]:
            raise ValueError(f"{self.book} has {BOOKS[self.book]} chapters")
        return self


def _streaks(days: set[date], now: date) -> tuple[int, int]:
    """(current, longest) runs of days with reading. Today not being done yet does not break a run."""
    longest = run = 0
    previous = None
    for day in sorted(days):
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        longest = max(longest, run)
        previous = day
    current = run if previous and now - previous <= timedelta(days=1) else 0
    return current, longest


def _readings(conn, plan_id: int) -> list[dict]:
    rows = conn.execute(
        "SELECT id, day, book, chapter, read_on FROM bible_readings WHERE plan_id = ? ORDER BY seq", [plan_id]
    )
    return [dict(r) for r in rows]


def _summary(conn, plan) -> dict:
    now = today(conn)
    readings = _readings(conn, plan["id"])
    unread = [r for r in readings if not r["read_on"]]
    overdue = [r for r in unread if r["day"] and r["day"] < now.isoformat()]
    current, longest = _streaks({date.fromisoformat(r["read_on"]) for r in readings if r["read_on"]}, now)
    todays = [r for r in readings if r["day"] == now.isoformat()]
    return {
        **dict(plan),
        "archived": bool(plan["archived"]),
        "chapters_total": len(readings),
        "chapters_read": len(readings) - len(unread),
        "percent": round(100 * (len(readings) - len(unread)) / len(readings), 1),
        "finished": not unread,
        "current_streak": current,
        "longest_streak": longest,
        "chapters_overdue": len(overdue),
        "days_overdue": len({r["day"] for r in overdue}),
        "today": {"label": label([(r["book"], r["chapter"]) for r in todays]), "readings": todays},
        "next": unread[0] if unread else None,
    }


def _create(plan: dict, scheduled: list[tuple[int | None, tuple[str, int]]]) -> dict:
    start = plan["start_date"]
    days = [None if d is None else start + timedelta(days=d) for d, _ in scheduled]
    with db.tx() as conn:
        plan_id = db.insert(conn, "bible_plans", plan | {"start_date": start.isoformat()})
        conn.executemany(
            "INSERT INTO bible_readings (plan_id, seq, day, book, chapter) VALUES (?, ?, ?, ?, ?)",
            [(plan_id, i, d and d.isoformat(), *ref) for i, (d, (_, ref)) in enumerate(zip(days, scheduled))],
        )
        return _summary(conn, get_or_404(conn, "bible_plans", plan_id))


@router.get("/books")
def list_books():
    return [
        {"name": name, "chapters": count, "testament": "old" if name in OLD_TESTAMENT else "new"}
        for name, count in BOOKS.items()
    ]


@router.post("/plans/year", status_code=201)
def create_year_plan(body: YearPlan):
    if body.reading_order != "mixed":
        books = [*body.first_books, *(b for b in BOOKS if b not in body.first_books)]
        scheduled = spread(chapters(books), YEAR_DAYS)
    else:
        both = spread(chapters(OLD_TESTAMENT), YEAR_DAYS) + spread(chapters(NEW_TESTAMENT), YEAR_DAYS)
        scheduled = sorted(both, key=lambda item: item[0])  # stable: Old Testament first each day
    end = body.start_date + timedelta(days=YEAR_DAYS - 1)
    return _create({**body.model_dump(exclude={"first_books"}), "kind": "year", "end_date": end.isoformat()}, scheduled)


@router.post("/plans/book", status_code=201)
def create_book_plan(body: BookPlan):
    refs = chapters(body.books)
    pace = body.chapters_per_day
    end = body.start_date + timedelta(days=(len(refs) - 1) // pace) if pace else None
    plan = {
        "name": body.name or ", ".join(body.books)[:200],
        "kind": "book",
        "start_date": body.start_date,
        "end_date": end and end.isoformat(),
    }
    return _create(plan, [(i // pace if pace else None, ref) for i, ref in enumerate(refs)])


@router.get("/plans")
def list_plans(archived: bool = False):
    with db.tx(write=False) as conn:
        rows = conn.execute("SELECT * FROM bible_plans WHERE archived = ? ORDER BY start_date, id", [archived])
        return [_summary(conn, plan) for plan in rows.fetchall()]


@router.get("/plans/{plan_id}")
def get_plan(plan_id: int):
    """Progress plus every chapter in the plan."""
    with db.tx(write=False) as conn:
        plan = get_or_404(conn, "bible_plans", plan_id)
        return {**_summary(conn, plan), "readings": _readings(conn, plan_id)}


@router.patch("/plans/{plan_id}")
def change_plan(plan_id: int, body: PlanChange):
    with db.tx() as conn:
        get_or_404(conn, "bible_plans", plan_id)
        if values := body.model_dump(exclude_none=True):
            db.update(conn, "bible_plans", plan_id, values)
        return _summary(conn, get_or_404(conn, "bible_plans", plan_id))


@router.delete("/plans/{plan_id}", status_code=204)
def delete_plan(plan_id: int):
    """Deletes the plan and its progress. Notes are kept."""
    with db.tx() as conn:
        get_or_404(conn, "bible_plans", plan_id)
        conn.execute("DELETE FROM bible_plans WHERE id = ?", [plan_id])


@router.post("/plans/{plan_id}/mark")
def mark_readings(plan_id: int, body: Mark):
    """Mark chapters read or unread. A chapter already read keeps its date unless read_on is given."""
    with db.tx() as conn:
        plan = get_or_404(conn, "bible_plans", plan_id)
        now = today(conn)
        if body.read_on and body.read_on > now:
            raise HTTPException(422, "The reading date can't be in the future")
        ids = set(body.reading_ids)
        if not ids <= {r["id"] for r in _readings(conn, plan_id)}:
            raise HTTPException(422, "Some of those chapters are not in this plan")
        if not body.read:
            sql, value = "UPDATE bible_readings SET read_on = ? WHERE id = ?", None
        elif body.read_on:
            sql, value = "UPDATE bible_readings SET read_on = ? WHERE id = ?", body.read_on.isoformat()
        else:
            sql, value = "UPDATE bible_readings SET read_on = coalesce(read_on, ?) WHERE id = ?", now.isoformat()
        conn.executemany(sql, [(value, i) for i in ids])
        return _summary(conn, plan)


@router.put("/plans/{plan_id}/order")
def reorder_books(plan_id: int, body: BookOrder):
    """Choose what comes next. Unread chapters move into the new book order, starting with the
    earliest unread day. The daily amount, and everything already read, stay as they are."""
    with db.tx() as conn:
        plan = get_or_404(conn, "bible_plans", plan_id)
        if plan["reading_order"] == "mixed":
            raise HTTPException(422, "This plan reads both Testaments side by side, so its books can't be reordered")
        unread = conn.execute(
            "SELECT id, seq, day, book, chapter FROM bible_readings WHERE plan_id = ? AND read_on IS NULL"
            " ORDER BY seq", [plan_id],
        ).fetchall()
        if sorted(body.books) != sorted({r["book"] for r in unread}):
            raise HTTPException(409, "The plan has changed since this list was loaded. Refresh and try again")
        slots = [(r["seq"], r["day"]) for r in unread]
        ordered = sorted(unread, key=lambda r: (body.books.index(r["book"]), r["chapter"]))
        # Step aside first so no two rows share a position part-way through.
        conn.executemany("UPDATE bible_readings SET seq = -1 - seq WHERE id = ?", [(r["id"],) for r in unread])
        conn.executemany(
            "UPDATE bible_readings SET seq = ?, day = ? WHERE id = ?",
            [(seq, day, r["id"]) for (seq, day), r in zip(slots, ordered)],
        )
        if plan["kind"] == "year":
            db.update(conn, "bible_plans", plan_id, {"reading_order": "custom"})
        return _summary(conn, get_or_404(conn, "bible_plans", plan_id))


@router.post("/plans/{plan_id}/reschedule")
def reschedule(plan_id: int, body: Reschedule):
    """Catch up: spread the unread chapters evenly from today through the end date."""
    with db.tx() as conn:
        plan = get_or_404(conn, "bible_plans", plan_id)
        start = max(today(conn), date.fromisoformat(plan["start_date"]))
        end = body.end_date or (plan["end_date"] and date.fromisoformat(plan["end_date"]))
        if not end or end < start:
            raise HTTPException(422, "Choose an end date that is today or later")
        unread = [r["id"] for r in _readings(conn, plan_id) if not r["read_on"]]
        if not unread:
            raise HTTPException(422, "This plan is already finished")
        conn.executemany(
            "UPDATE bible_readings SET day = ? WHERE id = ?",
            [((start + timedelta(days=d)).isoformat(), i) for d, i in spread(unread, (end - start).days + 1)],
        )
        db.update(conn, "bible_plans", plan_id, {"end_date": end.isoformat()})
        return _summary(conn, get_or_404(conn, "bible_plans", plan_id))


@router.get("/notes")
def list_notes(book: str | None = None, chapter: int | None = None):
    with db.tx(write=False) as conn:
        rows = conn.execute(
            "SELECT * FROM bible_notes WHERE (?1 IS NULL OR book = ?1) AND (?2 IS NULL OR chapter = ?2)"
            " ORDER BY updated_at DESC, id DESC",
            (book, chapter),
        )
        return [dict(r) for r in rows]


@router.post("/notes", status_code=201)
def create_note(body: NoteIn):
    now = utcnow().isoformat()
    with db.tx() as conn:
        note_id = db.insert(conn, "bible_notes", body.model_dump() | {"created_at": now, "updated_at": now})
        return dict(get_or_404(conn, "bible_notes", note_id))


@router.put("/notes/{note_id}")
def replace_note(note_id: int, body: NoteIn):
    with db.tx() as conn:
        get_or_404(conn, "bible_notes", note_id)
        db.update(conn, "bible_notes", note_id, body.model_dump() | {"updated_at": utcnow().isoformat()})
        return dict(get_or_404(conn, "bible_notes", note_id))


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: int):
    with db.tx() as conn:
        get_or_404(conn, "bible_notes", note_id)
        conn.execute("DELETE FROM bible_notes WHERE id = ?", [note_id])


def calendar_items(conn, first: date, last: date) -> list[dict]:
    rows = conn.execute(
        "SELECT p.id AS plan_id, p.name, r.day, r.book, r.chapter, r.read_on FROM bible_readings r"
        " JOIN bible_plans p ON p.id = r.plan_id WHERE NOT p.archived AND r.day BETWEEN ? AND ?"
        " ORDER BY p.id, r.day, r.seq",
        [first.isoformat(), last.isoformat()],
    )
    items = []
    for (plan_id, name, day), group in groupby(rows, key=lambda r: (r["plan_id"], r["name"], r["day"])):
        group = list(group)
        items.append({
            "type": "reading",
            "id": plan_id,
            "title": label([(r["book"], r["chapter"]) for r in group]),
            "plan": name,
            "all_day": True,
            "start": f"{day}T00:00:00",
            "end": f"{day}T00:00:00",
            "done": all(r["read_on"] for r in group),
        })
    return items
