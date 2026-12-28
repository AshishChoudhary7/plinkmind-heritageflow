-- Plinkmind Audience Flow: SQLite schema
-- Site content (loaded from data/demo_fort.json)

CREATE TABLE IF NOT EXISTS site (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    data_json     TEXT NOT NULL,          -- full site block (hours, levels, map)
    content_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS zones (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    capacity      INTEGER NOT NULL CHECK (capacity > 0),
    description   TEXT,
    polygon_json  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gates (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    directions    TEXT NOT NULL,          -- "entry,exit"
    x REAL, y REAL
);

CREATE TABLE IF NOT EXISTS scanners (
    id            TEXT PRIMARY KEY,
    gate_id       TEXT NOT NULL REFERENCES gates(id),
    label         TEXT NOT NULL,
    last_seen_at  TEXT                    -- heartbeat, for "gate online/offline"
);

CREATE TABLE IF NOT EXISTS monuments (
    id            TEXT PRIMARY KEY,
    zone_id       TEXT NOT NULL REFERENCES zones(id),
    title         TEXT NOT NULL,
    summary       TEXT,
    story         TEXT,
    image         TEXT,
    audio         TEXT,
    x REAL, y REAL
);

CREATE TABLE IF NOT EXISTS places (
    id            TEXT PRIMARY KEY,
    category      TEXT NOT NULL CHECK (category IN ('food','shopping','stay','transport','facilities')),
    name          TEXT NOT NULL,
    description   TEXT,
    price         TEXT,
    hours         TEXT,
    location      TEXT,
    inside_site   INTEGER NOT NULL DEFAULT 0,
    x REAL, y REAL,
    last_updated  TEXT NOT NULL
);

-- Operational data

CREATE TABLE IF NOT EXISTS visitors (           -- anonymous: no name, phone or email
    id            TEXT PRIMARY KEY,             -- random ID made on the phone
    source        TEXT NOT NULL DEFAULT 'real' CHECK (source IN ('real','sim')),
    location_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
    id            TEXT PRIMARY KEY,
    visitor_id    TEXT REFERENCES visitors(id) ON DELETE SET NULL,
    visit_date    TEXT NOT NULL,
    ticket_type   TEXT NOT NULL DEFAULT 'standard',
    qr_payload    TEXT NOT NULL,                -- signed string shown as the QR code
    status        TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','inside','exited','revoked')),
    source        TEXT NOT NULL DEFAULT 'real' CHECK (source IN ('real','sim')),
    issued_at     TEXT NOT NULL,
    code          TEXT                          -- short number staff can type at the gate; only good on visit_date
);

CREATE TABLE IF NOT EXISTS scans (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id     TEXT,                         -- NULL when the QR could not be read as a ticket
    scanner_id    TEXT REFERENCES scanners(id),
    gate_id       TEXT REFERENCES gates(id),
    direction     TEXT NOT NULL CHECK (direction IN ('entry','exit')),
    result        TEXT NOT NULL CHECK (result IN ('accepted','rejected')),
    reason        TEXT CHECK (reason IN ('invalid_qr','already_used','signature_error','invalid_ticket')),
    scanned_at    TEXT NOT NULL,                -- time on the scanner (may be earlier if offline)
    received_at   TEXT NOT NULL,                -- time the server got it
    offline       INTEGER NOT NULL DEFAULT 0,
    source        TEXT NOT NULL DEFAULT 'real' CHECK (source IN ('real','sim'))
);

CREATE TABLE IF NOT EXISTS pings (              -- anonymous location, only if opted in
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id    TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
    zone_id       TEXT REFERENCES zones(id),
    x REAL, y REAL,
    method        TEXT NOT NULL CHECK (method IN ('gps','im_here','sim')),
    at            TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS zone_history (       -- once a minute: people per zone (counts only, no IDs)
    at            TEXT NOT NULL,                -- site time, to the minute
    ref           TEXT NOT NULL,                -- zone / sub-zone id, or '_inside' for the whole site
    count         INTEGER NOT NULL,
    sim           INTEGER NOT NULL DEFAULT 0    -- 1 while the crowd simulator was running
);
CREATE INDEX IF NOT EXISTS idx_history_at ON zone_history(at);

CREATE TABLE IF NOT EXISTS alerts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    zone_id       TEXT REFERENCES zones(id),
    kind          TEXT NOT NULL,                -- 'zone_red', 'zone_amber', 'gate_offline', ...
    message       TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    acknowledged_at TEXT,
    ref           TEXT,                         -- what it is about, e.g. 'A' or 'SC2'
    resolved_at   TEXT                          -- set automatically when the problem clears
);

CREATE TABLE IF NOT EXISTS staff_actions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    kind          TEXT NOT NULL CHECK (kind IN ('recommend_zone','hold_entry','release_entry','one_way','checklist','emergency')),
    payload_json  TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    active        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS deletion_log (       -- proof that deletions happened, with no personal data
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    deleted_at    TEXT NOT NULL,
    rows_removed  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    at            TEXT NOT NULL,
    actor         TEXT NOT NULL,                -- 'manager', 'scanner:SC1', 'system', 'demo'
    action        TEXT NOT NULL,
    detail_json   TEXT
);

CREATE TABLE IF NOT EXISTS devices (            -- on-site hardware (see docs/HARDWARE.md); set up with tools/devices.py
    id            TEXT PRIMARY KEY,
    kind          TEXT NOT NULL CHECK (kind IN ('occupancy','flow','gate')),
    label         TEXT NOT NULL,
    area          TEXT,                         -- zone or sub-zone it counts (occupancy, flow)
    other_area    TEXT,                         -- flow between two areas: the area on the other side of the door
    scanner_id    TEXT,                         -- the scanner a gate device acts as
    key_hash      TEXT NOT NULL,                -- SHA-256 of its secret key; the key itself is never stored
    enabled       INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT NOT NULL,
    last_seen_at  TEXT,
    last_count    INTEGER,                      -- newest reading of an occupancy device
    last_count_at TEXT
);

CREATE TABLE IF NOT EXISTS device_readings (    -- counts only: no images, faces or phone identifiers
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id     TEXT NOT NULL REFERENCES devices(id),
    message_id    TEXT NOT NULL,                -- chosen by the device, so a re-sent message is counted once
    at            TEXT NOT NULL,                -- when it was measured
    received_at   TEXT NOT NULL,
    count         INTEGER,
    people_in     INTEGER,
    people_out    INTEGER,
    UNIQUE (device_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_readings_at ON device_readings(at);

CREATE TABLE IF NOT EXISTS area_flow (          -- running in-minus-out from door counters, restarted every day
    area          TEXT PRIMARY KEY,
    date          TEXT NOT NULL,
    net           INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scans_time   ON scans(received_at);
CREATE INDEX IF NOT EXISTS idx_pings_time   ON pings(at);
CREATE INDEX IF NOT EXISTS idx_pings_zone   ON pings(zone_id, at);
CREATE INDEX IF NOT EXISTS idx_pings_vis    ON pings(visitor_id, at);   -- fast deletes and latest-ping lookups
CREATE INDEX IF NOT EXISTS idx_tickets_src  ON tickets(source, status);
CREATE INDEX IF NOT EXISTS idx_scans_src    ON scans(source);
CREATE INDEX IF NOT EXISTS idx_tickets_vis  ON tickets(visitor_id);
