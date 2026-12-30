import pytest


def test_add_rate_and_note(api):
    book = api.post("/api/books", json={"title": " Persuasion ", "author": "Jane Austen"}).json()
    assert (book["title"], book["status"], book["finished_on"], book["rating"]) == ("Persuasion", "reading", None, None)
    done = api.put(f"/api/books/{book['id']}", json={"title": "Persuasion", "author": "Jane Austen", "status": "finished", "rating": 5,
                                                     "notes": "The letter!"}).json()
    assert (done["finished_on"], done["rating"], done["notes"]) == ("2027-01-01", 5, "The letter!")
    again = api.put(f"/api/books/{book['id']}", json={"title": "Persuasion", "status": "reading", "finished_on": "2026-05-01"}).json()
    assert again["finished_on"] is None  # reading it again: no longer counted as finished


def test_finished_today_where_she_is(api, clock):
    clock("2027-01-01T03:00")  # still New Year's Eve in the east
    assert api.post("/api/books", json={"title": "A", "status": "finished"}).json()["finished_on"] == "2026-12-31"
    assert api.post("/api/books", json={"title": "B", "status": "finished", "finished_on": "2027-01-01"}).status_code == 422


@pytest.mark.parametrize("bad", [{"title": "  "}, {"rating": 0}, {"rating": 6}, {"rating": 4.5}, {"status": "lost"}, {"pages": 3}])
def test_refuses(api, bad):
    assert api.post("/api/books", json={"title": "A"} | bad).status_code == 422


def test_order_and_goals(api):
    for title, day in (("Old", "2026-03-01"), ("New", "2026-12-30")):
        api.post("/api/books", json={"title": title, "status": "finished", "finished_on": day})
    api.post("/api/books", json={"title": "Later", "status": "want"})
    assert api.put("/api/books/goals/2027", json={"books": 12}).status_code == 204
    api.put("/api/books/goals/2027", json={"books": 24})
    api.put("/api/books/goals/2026", json={"books": 5})
    api.put("/api/books/goals/2026", json={"books": None})
    found = api.get("/api/books").json()
    assert [b["title"] for b in found["books"]] == ["New", "Old", "Later"]
    assert found["goals"] == {"2027": 24}
    for bad in ({"books": 0}, {}):
        assert api.put("/api/books/goals/2027", json=bad).status_code == 422
    assert api.put("/api/books/goals/3000", json={"books": 1}).status_code == 422


def test_delete_can_be_undone(api):
    book = api.post("/api/books", json={"title": "Emma", "rating": 4, "notes": "Matchmaking"}).json()
    gone = api.delete(f"/api/books/{book['id']}").json()
    assert gone["label"] == "Deleted “Emma”" and api.get("/api/books").json()["books"] == []
    api.post(f"/api/undo/{gone['undo']}")
    assert api.get("/api/books").json()["books"] == [book]
    assert api.delete("/api/books/99").status_code == 404


def test_needs_login(anon):
    assert anon.get("/api/books").status_code == 401
