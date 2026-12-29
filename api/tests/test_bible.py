from collections import Counter
from datetime import date, timedelta

import pytest

from app.bible_data import BOOKS, NEW_TESTAMENT, OLD_TESTAMENT, label


def year(api, order="canonical", start="2027-01-01"):
    response = api.post("/api/bible/plans/year", json={"start_date": start, "reading_order": order})
    assert response.status_code == 201, response.text
    return api.get(f"/api/bible/plans/{response.json()['id']}").json()


def mark(api, plan, readings, **extra):
    return api.post(f"/api/bible/plans/{plan['id']}/mark",
                    json={"reading_ids": [r["id"] for r in readings], **extra})


def test_canon():
    assert (len(OLD_TESTAMENT), sum(OLD_TESTAMENT.values())) == (39, 929)
    assert (len(NEW_TESTAMENT), sum(NEW_TESTAMENT.values())) == (27, 260)


def test_label():
    assert label([("Genesis", 50), ("Exodus", 1), ("Exodus", 2)]) == "Genesis 50, Exodus 1–2"
    assert label([]) == ""


@pytest.mark.parametrize("order", ["canonical", "mixed"])
def test_year_plan_covers_every_chapter_once_in_365_days(api, order):
    plan = year(api, order)
    refs = [(r["book"], r["chapter"]) for r in plan["readings"]]
    assert len(set(refs)) == len(refs) == 1189
    assert plan["end_date"] == "2027-12-31"
    per_day = Counter(r["day"] for r in plan["readings"])
    assert set(per_day) == {(date(2027, 1, 1) + timedelta(days=n)).isoformat() for n in range(365)}
    assert set(per_day.values()) <= ({3, 4} if order == "canonical" else {2, 3, 4})
    # Each testament stays in book order.
    order_of = {ref: i for i, ref in enumerate((b, c) for b, n in BOOKS.items() for c in range(1, n + 1))}
    for testament in (OLD_TESTAMENT, NEW_TESTAMENT):
        positions = [order_of[r] for r in refs if r[0] in testament]
        assert positions == sorted(positions)
    if order == "mixed":
        assert plan["today"]["label"] == "Genesis 1–3, Matthew 1"
        assert {r["day"] for r in plan["readings"] if r["book"] in OLD_TESTAMENT} == set(per_day)


def test_progress_streak_and_overdue(api, clock):
    plan = year(api)
    by_day = {}
    for r in plan["readings"]:
        by_day.setdefault(r["day"], []).append(r)
    mark(api, plan, by_day["2027-01-01"])
    clock("2027-01-02T18:00")
    assert mark(api, plan, by_day["2027-01-02"]).json()["current_streak"] == 2
    clock("2027-01-03T18:00")  # not read yet today: streak still alive, nothing overdue
    s = api.get("/api/bible/plans").json()[0]
    assert (s["current_streak"], s["days_overdue"]) == (2, 0)
    clock("2027-01-05T18:00")
    s = api.get("/api/bible/plans").json()[0]
    assert (s["current_streak"], s["longest_streak"], s["days_overdue"]) == (0, 2, 2)
    assert s["chapters_overdue"] == len(by_day["2027-01-03"]) + len(by_day["2027-01-04"])
    s = mark(api, plan, by_day["2027-01-03"] + by_day["2027-01-04"], read_on="2027-01-04").json()
    assert (s["current_streak"], s["days_overdue"]) == (1, 0)


def test_mark_rules(api, clock):
    plan = year(api)
    first = plan["readings"][:1]
    mark(api, plan, first)
    clock("2027-01-02T18:00")
    mark(api, plan, first)
    assert api.get("/api/bible/plans/1").json()["readings"][0]["read_on"] == "2027-01-01"
    assert mark(api, plan, first, read=False).json()["chapters_read"] == 0
    assert mark(api, plan, first, read_on="2027-01-03").status_code == 422
    other = year(api)
    assert mark(api, plan, other["readings"][:1]).status_code == 422


def test_reschedule(api, clock):
    plan = year(api, "mixed")
    mark(api, plan, plan["readings"][:4])
    clock("2027-06-01T18:00")
    s = api.post("/api/bible/plans/1/reschedule", json={}).json()
    assert (s["days_overdue"], s["end_date"], s["chapters_read"]) == (0, "2027-12-31", 4)
    unread = [r for r in api.get("/api/bible/plans/1").json()["readings"] if not r["read_on"]]
    assert len(unread) == 1185
    assert (unread[0]["day"], unread[-1]["day"]) == ("2027-06-01", "2027-12-31")
    counts = Counter(r["day"] for r in unread).values()
    assert max(counts) - min(counts) <= 1
    assert api.post("/api/bible/plans/1/reschedule", json={"end_date": "2027-05-31"}).status_code == 422


def test_book_study(api, clock):
    paced = api.post("/api/bible/plans/book",
                     json={"books": ["John", "Ruth"], "start_date": "2027-01-01", "chapters_per_day": 2}).json()
    assert (paced["name"], paced["chapters_total"], paced["end_date"]) == ("John, Ruth", 25, "2027-01-13")
    free = api.post("/api/bible/plans/book", json={"books": ["Jude"], "start_date": "2027-01-01"}).json()
    clock("2027-03-01T18:00")
    free = api.get(f"/api/bible/plans/{free['id']}").json()
    assert (free["days_overdue"], free["end_date"], free["next"]["book"]) == (0, None, "Jude")
    done = mark(api, free, free["readings"]).json()
    assert (done["finished"], done["percent"], done["next"]) == (True, 100.0, None)
    for books in ([], ["Hezekiah"], ["Jude", "Jude"]):
        bad = {"books": books, "start_date": "2027-01-01"}
        assert api.post("/api/bible/plans/book", json=bad).status_code == 422


def test_archive_hides_from_calendar_and_delete_keeps_notes(api):
    year(api)
    note = {"book": "Genesis", "chapter": 1, "body": "In the beginning"}
    assert api.post("/api/bible/notes", json=note).status_code == 201
    day = {"from": "2027-01-01", "to": "2027-01-01"}
    assert len(api.get("/api/calendar", params=day).json()) == 1
    api.patch("/api/bible/plans/1", json={"archived": True})
    assert api.get("/api/calendar", params=day).json() == []
    assert api.get("/api/bible/plans").json() == []
    assert len(api.get("/api/bible/plans", params={"archived": True}).json()) == 1
    assert api.delete("/api/bible/plans/1").status_code == 204
    assert len(api.get("/api/bible/notes").json()) == 1


def test_notes(api):
    api.post("/api/bible/notes", json={"book": "John", "body": "Whole book"})
    api.post("/api/bible/notes", json={"book": "John", "chapter": 3, "body": "Chapter"})
    assert len(api.get("/api/bible/notes", params={"book": "John"}).json()) == 2
    assert len(api.get("/api/bible/notes", params={"book": "John", "chapter": 3}).json()) == 1
    changed = api.put("/api/bible/notes/2", json={"book": "John", "chapter": 4, "body": "Edited"}).json()
    assert (changed["chapter"], changed["body"]) == (4, "Edited")
    assert api.delete("/api/bible/notes/2").status_code == 204
    for bad in ({"book": "Jude", "chapter": 2, "body": "x"}, {"book": "Jude", "body": ""}):
        assert api.post("/api/bible/notes", json=bad).status_code == 422


def test_custom_plan_and_choosing_what_comes_next(api, clock):
    body = {"start_date": "2027-01-01", "reading_order": "custom", "first_books": ["John", "Ruth"]}
    assert api.post("/api/bible/plans/year", json=body).json()["today"]["label"] == "John 1–4"
    before = api.get("/api/bible/plans/1").json()
    refs = {r["id"]: (r["book"], r["chapter"]) for r in before["readings"]}
    mark(api, before, before["readings"][:2])  # half of today's reading
    clock("2027-01-02T18:00")

    left = list(dict.fromkeys(r["book"] for r in before["readings"][2:]))
    left.remove("Romans")
    order = {"books": ["Romans", *left]}
    s = api.put("/api/bible/plans/1/order", json=order).json()
    assert (s["next"]["book"], s["next"]["chapter"], s["next"]["day"]) == ("Romans", 1, "2027-01-01")
    after = api.get("/api/bible/plans/1").json()["readings"]
    assert [(r["id"], r["read_on"]) for r in after[:2]] == [(r["id"], "2027-01-01") for r in before["readings"][:2]]
    assert {r["id"]: (r["book"], r["chapter"]) for r in after} == refs  # ids still mean the same chapter
    assert [r["day"] for r in after] == [r["day"] for r in before["readings"]]
    assert [(r["book"], r["chapter"]) for r in after[17:20]] == [("Romans", 16), ("John", 3), ("John", 4)]
    assert api.put("/api/bible/plans/1/order", json={"books": ["Romans"]}).status_code == 409


def test_order_rules(api):
    year(api, "mixed")
    assert api.put("/api/bible/plans/1/order", json={"books": list(BOOKS)}).status_code == 422
    for bad in ({"reading_order": "canonical", "first_books": ["John"]},
                {"reading_order": "custom", "first_books": ["John", "John"]}):
        assert api.post("/api/bible/plans/year", json={"start_date": "2027-01-01"} | bad).status_code == 422
    api.post("/api/bible/plans/book", json={"books": ["Jude", "Titus"], "start_date": "2027-01-01"})
    s = api.put("/api/bible/plans/2/order", json={"books": ["Titus", "Jude"]}).json()
    assert (s["next"]["book"], s["reading_order"]) == ("Titus", None)
