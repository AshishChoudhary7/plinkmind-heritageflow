"""Tickets, gate scans and live counts (Step 2)."""
import pytest

from app import db, scans
from app import tickets as tk

SITE = "demofort"
TODAY = "2026-11-22"
T = "2026-11-22T10:00:00+05:30"


@pytest.fixture
def env(conn):
    db.load_site(conn)
    signer = tk.Signer()
    return conn, signer


def issue(conn, signer, date=TODAY, site=SITE, visitor="visitor_0001"):
    tk.ensure_visitor(conn, visitor, T)
    return tk.issue_ticket(conn, signer, site, visitor, date, T)


def do_scan(conn, signer, qr, direction="entry", scanner="SC1", at=T):
    return scans.process_scan(conn, signer.public_key, SITE, scanner, direction, qr, at, at)


# ---------------------------------------------------------------- QR format
def test_qr_round_trip(env):
    conn, signer = env
    t = issue(conn, signer)
    data, reason = tk.read_qr(t["qr"], signer.public_key, SITE)
    assert reason is None and data == {"t": t["id"], "s": SITE, "d": TODAY, "k": "standard"}
    assert t["qr"].startswith("HF2:")


def test_ticket_qr_is_small_enough_to_scan_off_a_screen(env):
    import segno
    conn, signer = env
    t = issue(conn, signer)
    q = segno.make(t["qr"], error="l")
    assert q.mode == "alphanumeric" and q.version <= 5         # was version 9 (53 x 53) with the long format
    assert len(t["qr"]) <= 125


def test_old_long_format_tickets_still_work(env):
    conn, signer = env
    tk.ensure_visitor(conn, "visitor_old1", T)
    qr = signer.make_qr({"t": "TAAAAABBBBB", "s": SITE, "d": TODAY, "k": "standard"})
    conn.execute("INSERT INTO tickets (id, visitor_id, visit_date, qr_payload, status, issued_at)"
                 " VALUES ('TAAAAABBBBB', 'visitor_old1', ?, ?, 'valid', ?)", (TODAY, qr, T))
    assert do_scan(conn, signer, qr)["result"] == "accepted"


def test_staff_can_type_the_ticket_number(env):
    conn, signer = env
    t = issue(conn, signer)
    assert do_scan(conn, signer, t["id"].lower())["result"] == "accepted"
    assert do_scan(conn, signer, t["id"], scanner="SC2")["reason"] == tk.ALREADY_USED
    assert do_scan(conn, signer, "T0000000000")["reason"] == tk.INVALID_QR


def test_compact_ticket_for_another_site_is_invalid(env):
    conn, signer = env
    qr = signer.make_compact_qr("T1234567890", "otherfort", TODAY)
    assert do_scan(conn, signer, qr)["reason"] == tk.INVALID_TICKET


@pytest.mark.parametrize("qr", ["", "hello", "https://example.com", "HF1.only-two", "HF1.@@@.@@@", "XX1.a.b"])
def test_garbage_is_invalid_qr(env, qr):
    conn, signer = env
    assert do_scan(conn, signer, qr)["reason"] == tk.INVALID_QR


def test_edited_ticket_is_signature_error(env):
    """Someone changes the date inside the QR: the signature no longer matches."""
    conn, signer = env
    import base64
    t = issue(conn, signer)
    raw = bytearray(base64.b32decode(t["qr"][4:] + "=" * (-len(t["qr"][4:]) % 8)))
    raw[6] += 1                                              # move the visit date by one day
    forged = "HF2:" + base64.b32encode(bytes(raw)).decode().rstrip("=")
    assert do_scan(conn, signer, forged)["reason"] == tk.SIGNATURE_ERROR


def test_ticket_signed_by_another_key_is_signature_error(env):
    conn, signer = env
    fake = tk.Signer().make_qr({"t": "TFAKE", "s": SITE, "d": TODAY, "k": "standard"})
    assert do_scan(conn, signer, fake)["reason"] == tk.SIGNATURE_ERROR


# ---------------------------------------------------------------- entry / exit rules
def test_entry_accepted_then_already_used(env):
    conn, signer = env
    t = issue(conn, signer)
    first = do_scan(conn, signer, t["qr"])
    assert first["result"] == "accepted" and first["reason"] is None
    second = do_scan(conn, signer, t["qr"], scanner="SC2")      # copied ticket at the next lane
    assert second["result"] == "rejected" and second["reason"] == tk.ALREADY_USED


def test_exit_flow(env):
    conn, signer = env
    t = issue(conn, signer)
    do_scan(conn, signer, t["qr"])
    assert do_scan(conn, signer, t["qr"], "exit", "SC3")["result"] == "accepted"
    assert do_scan(conn, signer, t["qr"], "exit", "SC3")["reason"] == tk.ALREADY_USED
    assert do_scan(conn, signer, t["qr"], "entry")["reason"] == tk.ALREADY_USED   # no re-entry on one ticket


def test_exit_without_entry_is_invalid(env):
    conn, signer = env
    t = issue(conn, signer)
    assert do_scan(conn, signer, t["qr"], "exit", "SC3")["reason"] == tk.INVALID_TICKET


@pytest.mark.parametrize("change", ["wrong_date", "wrong_site", "unknown", "revoked"])
def test_invalid_ticket_cases(env, change):
    conn, signer = env
    if change == "wrong_date":
        qr = issue(conn, signer, date="2026-11-21")["qr"]
    elif change == "wrong_site":
        qr = issue(conn, signer, site="otherfort")["qr"]
    elif change == "unknown":
        qr = signer.make_qr({"t": "TNOTREAL", "s": SITE, "d": TODAY, "k": "standard"})
    else:
        t = issue(conn, signer)
        conn.execute("UPDATE tickets SET status='revoked' WHERE id=?", (t["id"],))
        qr = t["qr"]
    assert do_scan(conn, signer, qr)["reason"] == tk.INVALID_TICKET


def test_gate_direction_and_unknown_scanner(env):
    conn, signer = env
    t = issue(conn, signer)
    with pytest.raises(scans.ScanError):
        do_scan(conn, signer, t["qr"], "entry", "SC3")     # East Gate is exit-only
    with pytest.raises(scans.ScanError):
        do_scan(conn, signer, t["qr"], "entry", "SC9")


# ---------------------------------------------------------------- offline batches and counts
def test_offline_batch_is_replayed_in_time_order(env):
    """A scanner lost Wi-Fi: it saved an entry and later an exit. They arrive out of order."""
    conn, signer = env
    t = issue(conn, signer)
    batch = [
        {"scanner_id": "SC3", "direction": "exit", "qr": t["qr"], "scanned_at": "2026-11-22T11:30:00+05:30"},
        {"scanner_id": "SC2", "direction": "entry", "qr": t["qr"], "scanned_at": "2026-11-22T10:05:00+05:30"},
    ]
    results = scans.process_batch(conn, signer.public_key, SITE, batch, "2026-11-22T11:31:00+05:30")
    assert [r["result"] for r in results] == ["accepted", "accepted"]
    assert all(r["offline"] for r in results)
    assert conn.execute("SELECT status FROM tickets").fetchone()[0] == "exited"


def test_occupancy_counts(env):
    conn, signer = env
    qrs = [issue(conn, signer, visitor=f"visitor_{i:04d}")["qr"] for i in range(5)]
    for qr in qrs:
        do_scan(conn, signer, qr)
    do_scan(conn, signer, qrs[0], "exit", "SC3")
    do_scan(conn, signer, qrs[1])                            # already used
    do_scan(conn, signer, "rubbish")                         # invalid qr
    occ = scans.occupancy(conn, TODAY)
    assert occ["inside_now"] == 4
    assert (occ["entries_today"], occ["exits_today"], occ["rejected_today"]) == (5, 1, 2)
    assert occ["rejected_by_reason"] == {tk.INVALID_QR: 1, tk.ALREADY_USED: 1, tk.SIGNATURE_ERROR: 0,
                                         tk.INVALID_TICKET: 0}


def test_scanner_online_status(env):
    from datetime import datetime
    conn, _ = env
    now = datetime.fromisoformat("2026-11-22T10:00:30+05:30")
    scans.heartbeat(conn, "SC1", "2026-11-22T10:00:25+05:30")
    scans.heartbeat(conn, "SC2", "2026-11-22T09:59:00+05:30")
    status = {s["id"]: s["status"] for s in scans.scanner_status(conn, now, TODAY)}
    assert status == {"SC1": "online", "SC2": "offline", "SC3": "not_connected"}


def test_signing_key_is_saved_and_reused(tmp_path):
    path = tmp_path / "keys" / "k.pem"
    a, b = tk.Signer(path), tk.Signer(path)
    assert a.public_key_b64 == b.public_key_b64


# ---------------------------------------------------------------- through the API
def test_api_visitor_ticket_scan_flow(client):
    assert client.post("/api/visitors", json={"id": "abc"}).status_code == 400          # too short
    assert client.post("/api/visitors", json={"id": "phone_1234abcd"}).status_code == 200
    t = client.post("/api/tickets", json={"visitor_id": "phone_1234abcd"}).json()
    r = client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]}).json()
    assert r["result"] == "accepted" and r["message"].startswith("Accepted")
    r2 = client.post("/api/scans", json={"scanner_id": "SC2", "direction": "entry", "qr": t["qr"]}).json()
    assert r2["reason"] == "already_used"
    occ = client.get("/api/occupancy").json()
    assert occ["inside_now"] >= 1
    assert {s["id"] for s in occ["scanners"]} == {"SC1", "SC2", "SC3"}
    assert client.get(f"/api/tickets/{t['id']}").json()["status"] == "inside"
    assert client.get("/api/public-key").json()["alg"] == "Ed25519"
    assert client.post("/api/scans", json={"scanner_id": "SC3", "direction": "entry", "qr": t["qr"]}).status_code == 400
    assert client.post("/api/tickets", json={"visitor_id": "nobody_00000"}).status_code == 404


def test_ticket_says_which_gate_it_came_in_by(client):
    """The visitor app starts its directions from that gate, without asking."""
    client.post("/api/demo/reset")
    client.post("/api/visitors", json={"id": "v_gate_test_001"})
    t = client.post("/api/tickets", json={"visitor_id": "v_gate_test_001"}).json()
    assert client.get(f"/api/tickets/{t['id']}").json()["entry_gate"] is None
    client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]})
    client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]})       # refused: already inside
    assert client.get(f"/api/tickets/{t['id']}").json()["entry_gate"] == "G1"
    client.post("/api/demo/reset")


def test_four_digit_gate_code(client):
    client.post("/api/demo/reset")
    codes = set()
    for i in range(30):
        client.post("/api/visitors", json={"id": f"v_code_test_{i:03d}"})
        t = client.post("/api/tickets", json={"visitor_id": f"v_code_test_{i:03d}"}).json()
        assert len(t["code"]) == 4 and t["code"].isdigit()
        codes.add(t["code"])
    assert len(codes) == 30, "every pass of the day has its own code"
    scan = lambda d, qr: client.post("/api/scans", json={"scanner_id": "SC1", "direction": d, "qr": qr}).json()
    a = scan("entry", t["code"])
    assert a["result"] == "accepted" and a["ticket_id"] == t["id"]
    assert scan("entry", t["code"])["reason"] == tk.ALREADY_USED
    assert scan("exit", f" {t['code']} ")["result"] == "accepted"
    unused = next(str(n) for n in range(1000, 9999) if str(n) not in codes)
    assert scan("entry", unused)["result"] == "rejected"
    client.post("/api/demo/reset")


def test_gate_code_only_works_on_its_day_and_old_passes_get_one(env):
    conn, signer = env
    t = issue(conn, signer)
    conn.execute("UPDATE tickets SET visit_date = '2020-01-01' WHERE id = ?", (t["id"],))
    assert do_scan(conn, signer, t["code"])["reason"] == tk.INVALID_QR
    assert tk.issue_ticket(conn, signer, "demofort", None, TODAY, f"{TODAY}T10:00:00+05:30", source="sim")["code"] is None
