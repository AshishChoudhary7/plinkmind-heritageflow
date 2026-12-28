"""Gate scans: decide Accepted / Rejected, record entry and exit, and count who is inside."""
import re
import sqlite3
from datetime import datetime, timedelta

from . import tickets as tk

SCANNER_ONLINE_SECONDS = 20
TICKET_NUMBER = re.compile(r"^T[0-9A-F]{10}$")
GATE_CODE = re.compile(r"^(\d{4}|\d{6})$")

MESSAGES = {
    tk.INVALID_QR: "Invalid QR: this is not a Heritage Fort ticket",
    tk.ALREADY_USED: "Already used: this ticket has already been scanned",
    tk.SIGNATURE_ERROR: "Signature error: this ticket has been changed or faked",
    tk.INVALID_TICKET: "Invalid ticket: wrong date, unknown or cancelled",
}


def _site_name(conn) -> str:
    row = conn.execute("SELECT name FROM site").fetchone()
    return row["name"] if row else "the site"


class ScanError(ValueError):
    """Bad request from a scanner (unknown scanner, wrong direction for the gate...)."""


def _scanner(conn, scanner_id):
    row = conn.execute("SELECT s.id, s.gate_id, g.directions FROM scanners s JOIN gates g ON g.id = s.gate_id"
                       " WHERE s.id = ?", (scanner_id,)).fetchone()
    if not row:
        raise ScanError(f"unknown scanner {scanner_id}")
    return row


def process_scan(conn: sqlite3.Connection, public_key, site_id: str, scanner_id: str, direction: str, qr: str,
                 scanned_at: str, received_at: str, offline: bool = False, source: str = "real") -> dict:
    """One scan. The caller commits."""
    sc = _scanner(conn, scanner_id)
    if direction not in sc["directions"].split(","):
        raise ScanError(f"{sc['gate_id']} does not allow {direction}")

    typed = (qr or "").strip().upper()
    if TICKET_NUMBER.match(typed):                 # staff typed the short ticket number printed under the QR
        row = conn.execute("SELECT qr_payload FROM tickets WHERE id = ?", (typed,)).fetchone()
        qr = row["qr_payload"] if row else typed
    elif GATE_CODE.match(typed):                   # or the 4-digit gate code, which only works on its own day
        row = conn.execute("SELECT qr_payload FROM tickets WHERE code = ? AND visit_date = ?", (typed, scanned_at[:10])).fetchone()
        qr = row["qr_payload"] if row else typed
    data, reason = tk.read_qr(qr, public_key, site_id)
    ticket_id = data["t"] if data else None
    ticket = None
    if data:
        ticket = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
        scan_date = scanned_at[:10]
        if data["s"] != site_id or data["d"] != scan_date or ticket is None or ticket["status"] == "revoked":
            reason = tk.INVALID_TICKET
        elif direction == "entry":
            if ticket["status"] != "valid":
                reason = tk.ALREADY_USED
        else:  # exit
            if ticket["status"] == "exited":
                reason = tk.ALREADY_USED
            elif ticket["status"] != "inside":
                reason = tk.INVALID_TICKET      # never came in through a gate

    result = "rejected" if reason else "accepted"
    if result == "accepted":
        conn.execute("UPDATE tickets SET status = ? WHERE id = ?",
                     ("inside" if direction == "entry" else "exited", ticket_id))
    cur = conn.execute(
        "INSERT INTO scans (ticket_id, scanner_id, gate_id, direction, result, reason, scanned_at, received_at,"
        " offline, source) VALUES (?,?,?,?,?,?,?,?,?,?)",
        (ticket_id if ticket else None, scanner_id, sc["gate_id"], direction, result, reason, scanned_at,
         received_at, int(offline), source))
    return {
        "scan_id": cur.lastrowid, "result": result, "reason": reason,
        "message": f"Accepted: welcome to {_site_name(conn)}" if result == "accepted" and direction == "entry"
        else "Accepted: thank you for visiting" if result == "accepted"
        else MESSAGES[reason].replace("Heritage Fort", _site_name(conn)),
        "ticket_id": ticket_id, "direction": direction, "gate_id": sc["gate_id"], "scanner_id": scanner_id,
        "scanned_at": scanned_at, "offline": offline,
    }


def process_batch(conn, public_key, site_id, scans: list[dict], received_at: str, source: str = "real") -> list[dict]:
    """Scans saved by a scanner while it was offline: replay them in the order they happened."""
    ordered = sorted(scans, key=lambda s: s["scanned_at"])
    return [process_scan(conn, public_key, site_id, s["scanner_id"], s["direction"], s["qr"], s["scanned_at"],
                         received_at, offline=True, source=source) for s in ordered]


def heartbeat(conn, scanner_id: str, at: str) -> None:
    _scanner(conn, scanner_id)
    conn.execute("UPDATE scanners SET last_seen_at = ? WHERE id = ?", (at, scanner_id))


def scanner_status(conn, now: datetime, today: str) -> list[dict]:
    cutoff = (now - timedelta(seconds=SCANNER_ONLINE_SECONDS)).isoformat(timespec="seconds")
    rows = conn.execute("""
        SELECT s.id, s.gate_id, s.label, s.last_seen_at, g.name AS gate_name,
          (SELECT COUNT(*) FROM scans x WHERE x.scanner_id = s.id AND x.result='accepted'
             AND substr(x.scanned_at,1,10) = :d) AS accepted,
          (SELECT COUNT(*) FROM scans x WHERE x.scanner_id = s.id AND x.result='rejected'
             AND substr(x.scanned_at,1,10) = :d) AS rejected,
          (SELECT MAX(x.scanned_at) FROM scans x WHERE x.scanner_id = s.id) AS last_scan_at
        FROM scanners s JOIN gates g ON g.id = s.gate_id ORDER BY s.id""", {"d": today}).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["status"] = ("not_connected" if not r["last_seen_at"]
                       else "online" if r["last_seen_at"] >= cutoff else "offline")
        out.append(d)
    return out


def occupancy(conn, today: str) -> dict:
    inside = conn.execute("SELECT COUNT(*) FROM tickets WHERE status = 'inside'").fetchone()[0]
    inside_real = conn.execute("SELECT COUNT(*) FROM tickets WHERE status = 'inside' AND source = 'real'").fetchone()[0]
    row = conn.execute("""
        SELECT
          SUM(result='accepted' AND direction='entry') AS entries,
          SUM(result='accepted' AND direction='exit')  AS exits,
          SUM(result='rejected')                       AS rejected
        FROM scans WHERE substr(scanned_at,1,10) = ?""", (today,)).fetchone()
    reasons = {r["reason"]: r["n"] for r in conn.execute(
        "SELECT reason, COUNT(*) n FROM scans WHERE result='rejected' AND substr(scanned_at,1,10)=? GROUP BY reason",
        (today,))}
    return {"inside_now": inside, "inside_real": inside_real, "entries_today": row["entries"] or 0, "exits_today": row["exits"] or 0,
            "rejected_today": row["rejected"] or 0,
            "rejected_by_reason": {r: reasons.get(r, 0) for r in MESSAGES}}


def recent_scans(conn, limit: int = 8) -> list[dict]:
    return [dict(r) for r in conn.execute(
        "SELECT id, scanner_id, gate_id, direction, result, reason, scanned_at, offline, source"
        " FROM scans ORDER BY id DESC LIMIT ?", (limit,))]
