"""Books: what she's reading, wants to read and has finished, with notes, a rating and a goal for each year."""
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path
from pydantic import Field, StringConstraints

from . import db, undo
from .common import Body, Text, Title, get_or_404, today

router = APIRouter(prefix="/api/books", tags=["books"])


class BookIn(Body):
    title: Title
    author: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    status: Literal["want", "reading", "finished"] = "reading"
    finished_on: date | None = Field(None, description="Only for a finished book. Left out: today")
    rating: int | None = Field(None, ge=1, le=5)
    notes: Text = ""


class GoalIn(Body):
    books: int | None = Field(ge=1, le=1000, description="null: no goal for that year")


def _values(conn, body: BookIn) -> dict:
    now = today(conn)
    finished = (body.finished_on or now) if body.status == "finished" else None
    if finished and finished > now:
        raise HTTPException(422, "The day you finished can't be in the future")
    return body.model_dump() | {"finished_on": finished and finished.isoformat()}


@router.get("")
def books():
    """Every book, the latest finished first, and the goal of each year that has one."""
    with db.tx(write=False) as conn:
        rows = conn.execute("SELECT * FROM books ORDER BY finished_on IS NULL, finished_on DESC, id DESC")
        return {
            "books": [dict(r) for r in rows],
            "goals": {r["year"]: r["books"] for r in conn.execute("SELECT * FROM book_goals")},
        }


@router.post("", status_code=201)
def add_book(body: BookIn):
    with db.tx() as conn:
        return dict(get_or_404(conn, "books", db.insert(conn, "books", _values(conn, body))))


@router.put("/goals/{year}", status_code=204)
def set_goal(year: Annotated[int, Path(ge=1900, le=2200)], body: GoalIn):
    with db.tx() as conn:
        conn.execute("DELETE FROM book_goals WHERE year = ?", [year])
        if body.books:
            db.insert(conn, "book_goals", {"year": year, "books": body.books})


@router.put("/{book_id}")
def change_book(book_id: int, body: BookIn):
    with db.tx() as conn:
        get_or_404(conn, "books", book_id)
        db.update(conn, "books", book_id, _values(conn, body))
        return dict(get_or_404(conn, "books", book_id))


@router.delete("/{book_id}")
def delete_book(book_id: int):
    with db.tx() as conn:
        get_or_404(conn, "books", book_id)
        return undo.remove(conn, "books", "id = ?", [book_id])
