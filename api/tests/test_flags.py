from app import db, flags
from app.common import save_setting


def test_flags_are_secret_until_captured_and_count_once(api):
    board = api.get("/api/flags").json()
    assert board["found"] == 0 and board["total"] == 22 and not board["complete"] and board["message"] is None
    assert all(f["flag"] is None and f["hint"] for f in board["flags"])
    assert not any(f.name in api.get("/api/flags").text for f in flags.FLAGS.values())

    first = api.post("/api/flags/sign").json()
    assert first["captured"] == "KATIE{eat_mor_chikin}" and first["board"]["found"] == 1 and not first["rooted"]
    again = api.post("/api/flags/sign").json()
    assert again["captured"] is None and again["board"]["found"] == 1
    assert api.post("/api/flags/root").status_code == 404


def test_the_ring_is_not_needed_to_finish(api):
    needed = [key for key, flag in flags.FLAGS.items() if not flag.bonus]
    assert len(needed) == 20
    replies = [api.post(f"/api/flags/{key}").json() for key in needed]
    assert [r["rooted"] for r in replies] == [False] * 19 + [True]
    assert replies[-2]["board"]["message"] is None and replies[-1]["board"]["message"] == flags.FINAL_MESSAGE
    bonus = api.post("/api/flags/steps").json()
    assert bonus["captured"] and not bonus["rooted"] and bonus["board"]["complete"]


SECRET = ("/backup", "/backup/", "/.mochi", "/.mochi/", "/.mochi/?file=../../root/root.txt", "/.mochi/flags/")


def test_the_folder_hides_until_the_first_flag(api):
    assert ".mochi" not in api.get("/robots.txt").text
    for path in SECRET:
        reply = api.get(path, follow_redirects=False)
        assert reply.status_code == 404 and "KATIE" not in reply.text
    api.post("/api/flags/pet")
    assert "Disallow: /.mochi/" in api.get("/robots.txt").text
    assert 'href="/.mochi/"' in api.get("/backup/").text
    listing = api.get("/.mochi/").text
    assert "Index of /.mochi" in listing and "todo.txt" in listing and "root.txt" not in listing
    assert api.get("/.mochi/flags/", follow_redirects=False).headers["location"] == "/#.mochi/flags"


def test_walking_out_of_the_folder_finds_the_flag(api):
    api.post("/api/flags/pet")
    assert "root.txt" in api.get("/.mochi/?file=todo.txt").text
    assert "/bin/purr" in api.get("/.mochi/?file=../../../../etc/passwd").text
    assert api.get("/api/flags").json()["found"] == 1
    for walk in ("../../root/root.txt", "..%2f..%2f..%2froot%2froot.txt", "%2e%2e/%2e%2e/root/root.txt", "/root/root.txt"):
        assert "KATIE{dot_dot_slash}" in api.get(f"/.mochi/?file={walk}").text
    assert api.get("/api/flags").json()["found"] == 2


def test_the_file_stays_quiet_when_there_are_more(api):
    api.post("/api/flags/pet")
    assert "You have root" not in api.get("/.mochi/?file=../../root/root.txt").text


def test_root_through_the_folder(api):
    for key, flag in flags.FLAGS.items():
        if not flag.bonus and key != "traversal":
            api.post(f"/api/flags/{key}")
    first = api.get("/.mochi/?file=../../root/root.txt").text
    assert "20/22" in first and "You have root" in first
    assert api.get("/api/flags").json()["complete"]
    assert "You have root" not in api.get("/.mochi/?file=../../root/root.txt").text


def test_no_real_file_can_be_read(api, tmp_path):
    api.post("/api/flags/pet")
    real = tmp_path / "real.txt"
    real.write_text("t0p-secret")
    for walk in (str(real), f"../..{real}", "../../etc/hosts", "../../data/katie-board.db", "../../app/app/flags.py", "../../proc/self/environ", ".", "..", "", "a\x00b"):
        reply = api.get("/.mochi/", params={"file": walk})
        assert reply.status_code == 404 and reply.text.startswith("cat: ") and "t0p-secret" not in reply.text


def test_flags_need_a_login(anon):
    for path in SECRET:  # looks like any other missing page, until there's a hunt to be on
        assert anon.get(path, follow_redirects=False).status_code == 404
    with db.tx() as conn:
        save_setting(conn, "flags", '["pet"]')
    for path in SECRET:
        reply = anon.get(path, follow_redirects=False)
        assert reply.status_code == 401 and "KATIE" not in reply.text
    with db.tx() as conn:
        save_setting(conn, "flags", "[]")
    assert ".mochi" not in anon.get("/robots.txt").text
    assert anon.get("/api/flags").status_code == 401
    assert anon.post("/api/flags/pet").status_code == 401
