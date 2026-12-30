import time

import httpx
import pytest

from app import launches


def launch(n, net, precision="Minute", **changes):
    return {"id": f"id{n}", "name": f"Falcon 9 Block 5 | Mission {n}", "net": net, "net_precision": {"name": precision},
            "mission": {"name": f"Mission {n}"}, "rocket": {"configuration": {"name": "Falcon 9"}},
            "pad": {"name": "SLC-40", "location": {"name": "Cape Canaveral SFS, FL, USA"}}} | changes


@pytest.fixture
def service(monkeypatch):
    calls = []

    def answer(*found, status=200):
        def get(url, **kwargs):
            calls.append(kwargs)
            return httpx.Response(status, request=httpx.Request("GET", url), json={"results": list(found)})
        monkeypatch.setattr(launches.httpx, "get", get)
        launches._state.update(tried=None)
        return calls
    launches._state.update(launches=[], tried=None)
    yield answer
    launches._state.update(launches=[], tried=None)


def ask(api):
    """The first answer comes at once; wait for the background check, then ask again."""
    api.get("/api/launches")
    for _ in range(200):
        body = api.get("/api/launches").json()
        if not body["checking"]:
            return body["next"]
        time.sleep(0.01)
    raise AssertionError("still checking")


def test_next_launch_and_only_one_lookup(api, service):
    calls = service(launch(1, "2027-01-02T17:38:00Z"), launch(2, "2027-01-12T18:20:00Z"))
    assert ask(api) == {"id": "id1", "mission": "Mission 1", "rocket": "Falcon 9", "place": "Cape Canaveral SFS, FL",
                        "at": "2027-01-02T17:38:00Z", "known_to": "minute"}
    ask(api)
    assert len(calls) == 1
    assert calls[0]["params"] == {"lsp__name": "SpaceX", "limit": 5}


def test_moves_on_after_a_launch(api, service, clock):
    service(launch(1, "2027-01-02T17:38:00Z"), launch(2, "2027-01-31T00:00:00Z", "Month"))
    clock("2027-01-02T18:00")
    assert ask(api)["mission"] == "Mission 1"
    clock("2027-01-02T18:09")
    assert (ask(api)["mission"], ask(api)["known_to"]) == ("Mission 2", "month")


def test_missing_details(api, service):
    service(launch(1, "2027-01-05T00:00:00Z", "Day", mission=None, pad=None, rocket=None))
    found = ask(api)
    assert (found["mission"], found["rocket"], found["place"], found["known_to"]) == ("Mission 1", "Falcon 9 Block 5", "", "day")


def test_outage_keeps_the_last_answer(api, service):
    service(launch(1, "2027-01-02T17:38:00Z"))
    ask(api)
    service(status=429)
    assert ask(api)["mission"] == "Mission 1"
    service({"nonsense": True})
    assert ask(api)["mission"] == "Mission 1"


def test_can_be_turned_off_and_needs_the_password(api, anon, service, monkeypatch):
    calls = service(launch(1, "2027-01-02T17:38:00Z"))
    monkeypatch.setenv("LAUNCHES", "false")
    assert api.get("/api/launches").json() == {"next": None, "coming": [], "checking": False}
    assert calls == []
    anon.cookies.clear()
    assert anon.get("/api/launches").status_code == 401
