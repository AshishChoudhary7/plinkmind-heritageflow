"""On-site hardware: people-counting cameras and sensors, door counters, and turnstiles / fixed QR readers.

Any make of device can be connected, directly or through a small bridge script, as long as it can send JSON over
HTTP(S). The format is described in docs/HARDWARE.md. Three kinds:

  occupancy  says how many people are in an area right now (camera analytics, LiDAR, thermal, a pressure mat...)
  flow       says how many people went in and out since its last message (door / line counter)
  gate       reads ticket QR codes and opens a barrier (turnstile, fixed reader); it acts as one of the site's scanners

An "area" is a zone or a sub-zone (building). Devices send counts only: never images, faces or phone identifiers.
"""
import hashlib
import hmac
import json
import re
import secrets
from datetime import datetime, timedelta

KINDS = ("occupancy", "flow", "gate")
ONLINE_SECONDS = 60                # silent for longer than this: offline, and the control room is alerted
HOLD_SECONDS = 600                 # keep an offline sensor's last count this long, so a crowded zone doesn't
                                   # suddenly look empty because its camera lost power
CLOCK_AHEAD_SECONDS = 120          # readings dated further in the future than this are refused
READING_DAYS = 30                  # raw readings are kept this long
DEVICE_ID = re.compile(r"^[A-Za-z0-9_-]{1,32}$")


class DeviceError(ValueError):
    """Bad device set-up or a request a device isn't allowed to make."""


# ---------------------------------------------------------------- set-up (used by tools/devices.py)
def area_ids(site: dict) -> set[str]:
    return {z["id"] for z in site["zones"]} | {s["id"] for s in site.get("subzones") or []}


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()       # secrets are 256-bit random, so a plain hash is enough


def _audit(conn, at: str, action: str, detail: dict) -> None:
    conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?, 'setup', ?, ?)",
                 (at, action, json.dumps(detail)))


def register(conn, site: dict, device_id: str, kind: str, label: str, at: str, area: str | None = None,
             other_area: str | None = None, scanner_id: str | None = None) -> str:
    """Add a device and return its key. The key is shown once; only its hash is stored."""
    if not DEVICE_ID.match(device_id):
        raise DeviceError("device id: 1-32 letters, digits, - or _")
    if kind not in KINDS:
        raise DeviceError(f"kind must be one of {', '.join(KINDS)}")
    if conn.execute("SELECT 1 FROM devices WHERE id = ?", (device_id,)).fetchone():
        raise DeviceError(f"{device_id} is already registered")
    if kind == "gate":
        if scanner_id not in {s["id"] for s in site["scanners"]}:
            raise DeviceError(f"a gate device needs one of the site's scanners, not {scanner_id}")
        area = other_area = None
    else:
        known = area_ids(site)
        if area not in known:
            raise DeviceError(f"unknown area {area}; this site has {', '.join(sorted(known))}")
        if other_area is not None and (kind != "flow" or other_area not in known or other_area == area):
            raise DeviceError("other_area is only for a flow counter between two different areas of the site")
        scanner_id = None
    secret = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO devices (id, kind, label, area, other_area, scanner_id, key_hash, created_at)"
                 " VALUES (?,?,?,?,?,?,?,?)",
                 (device_id, kind, label or device_id, area, other_area, scanner_id, _hash(secret), at))
    _audit(conn, at, "register_device", {"id": device_id, "kind": kind, "area": area, "scanner_id": scanner_id})
    return f"{device_id}.{secret}"


def new_key(conn, device_id: str, at: str) -> str:
    """Replace a device's key (lost or leaked). The old one stops working at once."""
    secret = secrets.token_urlsafe(32)
    if not conn.execute("UPDATE devices SET key_hash = ? WHERE id = ?", (_hash(secret), device_id)).rowcount:
        raise DeviceError(f"unknown device {device_id}")
    _audit(conn, at, "new_device_key", {"id": device_id})
    return f"{device_id}.{secret}"


def set_enabled(conn, device_id: str, enabled: bool, at: str) -> None:
    """A disabled device is refused, no longer counts, and raises no alerts. Its past readings stay."""
    if not conn.execute("UPDATE devices SET enabled = ? WHERE id = ?", (int(enabled), device_id)).rowcount:
        raise DeviceError(f"unknown device {device_id}")
    _audit(conn, at, "enable_device" if enabled else "disable_device", {"id": device_id})


def set_flow_count(conn, site: dict, area: str, count: int, at: str) -> None:
    """Correct an area's running door count after a head-count (door counters drift over a day)."""
    if area not in area_ids(site):
        raise DeviceError(f"unknown area {area}")
    if count < 0:
        raise DeviceError("count can't be negative")
    conn.execute("INSERT INTO area_flow (area, date, net) VALUES (?,?,?)"
                 " ON CONFLICT(area) DO UPDATE SET date = excluded.date, net = excluded.net", (area, at[:10], count))
    _audit(conn, at, "set_flow_count", {"area": area, "count": count})


def authenticate(conn, authorization: str | None):
    """The device behind an 'Authorization: Bearer <key>' header, or None."""
    scheme, _, key = (authorization or "").partition(" ")
    device_id, _, secret = key.strip().partition(".")
    if scheme.lower() != "bearer" or not secret:
        return None
    row = conn.execute("SELECT * FROM devices WHERE id = ? AND enabled = 1", (device_id,)).fetchone()
    return row if row and hmac.compare_digest(row["key_hash"], _hash(secret)) else None


# ---------------------------------------------------------------- readings
def heartbeat(conn, device_id: str, at: str) -> None:
    conn.execute("UPDATE devices SET last_seen_at = ? WHERE id = ?", (at, device_id))


def site_time(value: str | None, now: datetime) -> datetime:
    """A device's timestamp in site time (times without a zone are taken as site time)."""
    if not value:
        return now
    try:
        t = datetime.fromisoformat(value.replace("Z", "+00:00"))
        t = t.replace(tzinfo=now.tzinfo) if t.tzinfo is None else t.astimezone(now.tzinfo)
    except (ValueError, OverflowError):
        raise DeviceError("at must be an ISO date and time")
    if t > now + timedelta(seconds=CLOCK_AHEAD_SECONDS):
        raise DeviceError("at is in the future: check the device's clock")
    return min(t, now).replace(microsecond=0)


def _add_flow(conn, area: str, date: str, change: int) -> None:
    row = conn.execute("SELECT date, net FROM area_flow WHERE area = ?", (area,)).fetchone()
    if row and row["date"] > date:
        return                                     # a late reading from a day that is already closed
    start = row["net"] if row and row["date"] == date else 0       # every day starts empty
    conn.execute("INSERT INTO area_flow (area, date, net) VALUES (?,?,?)"
                 " ON CONFLICT(area) DO UPDATE SET date = excluded.date, net = excluded.net",
                 (area, date, max(0, start + change)))


def add_readings(conn, device, readings: list[dict], now: datetime) -> list[dict]:
    """Store readings in order of arrival; one result each. The caller commits.

    Safe to send again: a message_id that was already stored is reported as a duplicate and not counted twice."""
    if device["kind"] == "gate":
        raise DeviceError("gate devices send scans, not readings")
    received = now.isoformat(timespec="seconds")
    out = []
    for r in readings:
        mid = r["message_id"]
        try:
            at = site_time(r.get("at"), now).isoformat(timespec="seconds")
            if device["kind"] == "occupancy" and r.get("count") is None:
                raise DeviceError("an occupancy device sends count")
            if device["kind"] == "flow" and r.get("in") is None and r.get("out") is None:
                raise DeviceError("a flow device sends in and/or out")
        except DeviceError as e:
            out.append({"message_id": mid, "result": "rejected", "reason": str(e)})
            continue
        occupancy = device["kind"] == "occupancy"
        count = r["count"] if occupancy else None
        n_in, n_out = (None, None) if occupancy else (r.get("in") or 0, r.get("out") or 0)
        stored = conn.execute("INSERT OR IGNORE INTO device_readings (device_id, message_id, at, received_at, count,"
                              " people_in, people_out) VALUES (?,?,?,?,?,?,?)",
                              (device["id"], mid, at, received, count, n_in, n_out)).rowcount
        if not stored:
            out.append({"message_id": mid, "result": "duplicate"})
            continue
        if occupancy:                              # an older saved reading never replaces a newer one
            conn.execute("UPDATE devices SET last_count = ?, last_count_at = ? WHERE id = ?"
                         " AND (last_count_at IS NULL OR last_count_at <= ?)", (count, at, device["id"], at))
        else:
            _add_flow(conn, device["area"], at[:10], n_in - n_out)
            if device["other_area"]:               # a door between two areas: in to one is out of the other
                _add_flow(conn, device["other_area"], at[:10], n_out - n_in)
        out.append({"message_id": mid, "result": "accepted"})
    heartbeat(conn, device["id"], received)
    return out


def prune(conn, now: datetime) -> None:
    cutoff = (now - timedelta(days=READING_DAYS)).isoformat(timespec="seconds")
    conn.execute("DELETE FROM device_readings WHERE at < ?", (cutoff,))


# ---------------------------------------------------------------- what the rest of the server uses
def status(conn, now: datetime) -> list[dict]:
    """Every enabled device, for the control room (no keys)."""
    cutoff = (now - timedelta(seconds=ONLINE_SECONDS)).isoformat(timespec="seconds")
    return [dict(r) | {"status": "not_connected" if not r["last_seen_at"]
                       else "online" if r["last_seen_at"] >= cutoff else "offline"}
            for r in conn.execute("SELECT id, kind, label, area, other_area, scanner_id, last_seen_at, last_count,"
                                  " last_count_at FROM devices WHERE enabled = 1 ORDER BY id")]


def area_counts(conn, now: datetime) -> dict[str, dict]:
    """People per area according to its sensors: {area: {"count", "degraded"}}. Areas without a usable count are
    left out, and the caller falls back to phone positions.

    Occupancy sensors win over door counters. Several in one area are added up, so each should watch its own part.
    degraded = at least one of the area's sensors isn't reporting fresh counts, so the number may be too low."""
    fresh = (now - timedelta(seconds=ONLINE_SECONDS)).isoformat(timespec="seconds")
    held = (now - timedelta(seconds=HOLD_SECONDS)).isoformat(timespec="seconds")
    today = now.date().isoformat()
    by_area: dict[str, dict[str, list]] = {}
    for d in status(conn, now):
        for area in (d["area"], d["other_area"]):
            if area:
                by_area.setdefault(area, {"occupancy": [], "flow": []})[d["kind"]].append(d)
    net = {r["area"]: r["net"] for r in conn.execute("SELECT area, net FROM area_flow WHERE date = ?", (today,))}
    out = {}
    for area, kinds in by_area.items():
        usable = [d for d in kinds["occupancy"] if d["last_count_at"] and d["last_count_at"] >= held]
        if usable:
            out[area] = {"count": sum(d["last_count"] for d in usable),
                         "degraded": any(not d["last_count_at"] or d["last_count_at"] < fresh
                                         for d in kinds["occupancy"])}
        elif kinds["flow"] and area in net:
            out[area] = {"count": net[area],
                         "degraded": bool(kinds["occupancy"]) or any(d["status"] != "online" for d in kinds["flow"])}
    return out
