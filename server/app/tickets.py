"""Signed QR tickets.

QR text:  HF1.<payload>.<signature>
  payload   = base64url(JSON {"t": ticket id, "s": site id, "d": visit date, "k": ticket type})
  signature = base64url(Ed25519 signature of the payload text)

Scanners hold only the public key, so they can spot fakes and edits with no network.
"""
import base64
import hashlib
import json
from datetime import date, timedelta
import re
import secrets
import sqlite3
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

PREFIX = "HF1"
VISITOR_ID = re.compile(r"^[A-Za-z0-9_-]{8,64}$")

# Rejection reasons (same four as the flipbook)
INVALID_QR = "invalid_qr"
ALREADY_USED = "already_used"
SIGNATURE_ERROR = "signature_error"
INVALID_TICKET = "invalid_ticket"


def b64e(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


class Signer:
    """Holds the site's signing key. Made once and kept in data/keys (outside git)."""

    def __init__(self, key_path: Path | None = None):
        if key_path and key_path.exists():
            self._key = serialization.load_pem_private_key(key_path.read_bytes(), None)
        else:
            self._key = Ed25519PrivateKey.generate()
            if key_path:
                key_path.parent.mkdir(parents=True, exist_ok=True)
                key_path.write_bytes(self._key.private_bytes(
                    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        self.public_key: Ed25519PublicKey = self._key.public_key()

    @property
    def public_key_b64(self) -> str:
        return b64e(self.public_key.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))

    def make_qr(self, data: dict) -> str:
        """Original (long) format, HF1. Still accepted at the gates."""
        payload = b64e(json.dumps(data, separators=(",", ":"), sort_keys=True).encode())
        return f"{PREFIX}.{payload}.{b64e(self._key.sign(payload.encode()))}"

    def make_compact_qr(self, ticket_id: str, site_id: str, visit_date: str, ticket_type: str = "standard") -> str:
        """Compact format, HF2: about 120 characters instead of 180, so the QR has far fewer, bigger squares and
        phones can read it off another phone's screen."""
        payload = pack_compact(ticket_id, site_id, visit_date, ticket_type)
        return COMPACT_PREFIX + base64.b32encode(payload + self._key.sign(payload)).decode().rstrip("=")


# ---------------------------------------------------------------- compact ticket format (HF2)
# HF2:<base32 of: ticket id (5 bytes) | visit date as days since 2020-01-01 (2) | type (1) | site tag (2) | signature (64)>
# Upper-case letters and digits only, which QR codes store in their compact "alphanumeric" mode.
COMPACT_PREFIX = "HF2:"
EPOCH = date(2020, 1, 1)
TYPES = ["standard", "child", "senior", "student", "vip"]


def site_tag(site_id: str) -> bytes:
    return hashlib.sha256(site_id.encode()).digest()[:2]


def pack_compact(ticket_id: str, site_id: str, visit_date: str, ticket_type: str) -> bytes:
    tid = bytes.fromhex(ticket_id[1:])
    if len(tid) != 5:
        raise ValueError("compact tickets need ids like T1A2B3C4D5E")
    days = (date.fromisoformat(visit_date) - EPOCH).days
    kind = TYPES.index(ticket_type) if ticket_type in TYPES else 0
    return tid + days.to_bytes(2, "big") + bytes([kind]) + site_tag(site_id)


def read_compact(text: str, public_key, site_id: str | None) -> tuple[dict | None, str | None]:
    try:
        raw = base64.b32decode(text + "=" * (-len(text) % 8))
    except (ValueError, base64.binascii.Error):
        return None, INVALID_QR
    if len(raw) != 74:
        return None, INVALID_QR
    payload, sig = raw[:10], raw[10:]
    try:
        public_key.verify(sig, payload)
    except InvalidSignature:
        return None, SIGNATURE_ERROR
    visit = EPOCH + timedelta(days=int.from_bytes(payload[5:7], "big"))
    same_site = site_id is not None and payload[8:10] == site_tag(site_id)
    return {"t": "T" + payload[:5].hex().upper(), "s": site_id if same_site else "other-site",
            "d": visit.isoformat(), "k": TYPES[payload[7]] if payload[7] < len(TYPES) else "standard"}, None


def read_qr(qr: str, public_key: Ed25519PublicKey, site_id: str | None = None) -> tuple[dict | None, str | None]:
    """Check the QR text itself. Returns (ticket data, None) or (None, reason)."""
    text = (qr or "").strip()
    if text.upper().startswith(COMPACT_PREFIX):
        return read_compact(text[len(COMPACT_PREFIX):].upper(), public_key, site_id)
    parts = text.split(".")
    if len(parts) != 3 or parts[0] != PREFIX:
        return None, INVALID_QR
    payload, sig = parts[1], parts[2]
    try:
        data = json.loads(b64d(payload))
        sig_bytes = b64d(sig)
    except (ValueError, json.JSONDecodeError):
        return None, INVALID_QR
    if not isinstance(data, dict) or not {"t", "s", "d"} <= data.keys():
        return None, INVALID_QR
    try:
        public_key.verify(sig_bytes, payload.encode())
    except InvalidSignature:
        return None, SIGNATURE_ERROR
    return data, None


def new_ticket_id() -> str:
    return "T" + secrets.token_hex(5).upper()


def new_code(conn: sqlite3.Connection, visit_date: str) -> str:
    """The number staff type when the QR can't be scanned: 4 digits, different for every pass of the day.
    Easy to type, and so easy to guess: fine while testing, but tighten this before a real opening."""
    used = {r["code"] for r in conn.execute("SELECT code FROM tickets WHERE visit_date = ? AND code IS NOT NULL", (visit_date,))}
    digits = 4 if len(used) < 6000 else 6
    while True:
        code = str(secrets.randbelow(9 * 10 ** (digits - 1)) + 10 ** (digits - 1))
        if code not in used:
            return code


def ensure_visitor(conn: sqlite3.Connection, visitor_id: str, created_at: str, source: str = "real",
                   location_opt_in: bool = False) -> None:
    if not VISITOR_ID.match(visitor_id or ""):
        raise ValueError("visitor id must be 8-64 letters, digits, - or _")
    conn.execute("INSERT OR IGNORE INTO visitors (id, source, location_opt_in, created_at) VALUES (?,?,?,?)",
                 (visitor_id, source, int(location_opt_in), created_at))


def issue_ticket(conn: sqlite3.Connection, signer: Signer, site_id: str, visitor_id: str | None,
                 visit_date: str, issued_at: str, ticket_type: str = "standard", source: str = "real") -> dict:
    tid = new_ticket_id()
    qr = signer.make_compact_qr(tid, site_id, visit_date, ticket_type)
    code = new_code(conn, visit_date) if source == "real" else None          # simulated visitors never show theirs to anyone
    conn.execute("INSERT INTO tickets (id, visitor_id, visit_date, ticket_type, qr_payload, status, source, issued_at, code)"
                 " VALUES (?,?,?,?,?, 'valid', ?, ?, ?)",
                 (tid, visitor_id, visit_date, ticket_type, qr, source, issued_at, code))
    return {"id": tid, "visitor_id": visitor_id, "visit_date": visit_date, "ticket_type": ticket_type,
            "status": "valid", "qr": qr, "issued_at": issued_at, "code": code}
