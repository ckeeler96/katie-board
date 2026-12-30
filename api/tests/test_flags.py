from app import flags


def test_flags_are_secret_until_captured_and_count_once(api):
    board = api.get("/api/flags").json()
    assert board["found"] == 0 and board["total"] == 21 and not board["complete"] and board["message"] is None
    assert all(f["flag"] is None and f["hint"] for f in board["flags"])
    assert not any(f.name in api.get("/api/flags").text for f in flags.FLAGS.values())

    first = api.post("/api/flags/sign").json()
    assert first["captured"] == "KATIE{eat_mor_chikin}" and first["board"]["found"] == 1 and not first["rooted"]
    again = api.post("/api/flags/sign").json()
    assert again["captured"] is None and again["board"]["found"] == 1
    assert api.post("/api/flags/root").status_code == 404


def test_the_ring_is_not_needed_to_finish(api):
    needed = [key for key, flag in flags.FLAGS.items() if not flag.bonus]
    assert len(needed) == 19
    replies = [api.post(f"/api/flags/{key}").json() for key in needed]
    assert [r["rooted"] for r in replies] == [False] * 18 + [True]
    assert replies[-2]["board"]["message"] is None and replies[-1]["board"]["message"] == flags.FINAL_MESSAGE
    bonus = api.post("/api/flags/steps").json()
    assert bonus["captured"] and not bonus["rooted"] and bonus["board"]["complete"]


def test_flags_need_a_login(anon):
    assert anon.get("/api/flags").status_code == 401
    assert anon.post("/api/flags/pet").status_code == 401
