"""Daily report: gate totals and hourly entries/exits from scans, people per zone from the once-a-minute record."""
import csv
import io
import random
from datetime import datetime, timedelta

from app import config, crowd, db, report
from app import tickets as tk
from app.simulator import Simulator

START = datetime.fromisoformat("2026-11-30T10:00:00+05:30")


def run_day(conn, minutes=40, sim_flag=False):
    db.load_site(conn, config.DATA_DIR / "campus.json")
    site = db.site_bundle(conn)
    sim = Simulator(conn, tk.Signer(), site, random.Random(5))
    now = START
    sim.start(now)
    for i in range(minutes * 60):
        now += timedelta(seconds=1)
        sim.tick(now)
        if i % 60 == 59:
            snap = crowd.dashboard(conn, site, now, {"running": sim_flag}, update=False)
            with conn:
                report.record(conn, snap)
    return site, now


def test_report_counts_entries_and_zone_peaks(conn):
    site, now = run_day(conn)
    rep = report.daily(conn, site, "2026-11-30", include_sim=True)     # simulated visitors are source='sim'
    assert rep["entries"] > 0 and rep["entries"] == sum(h["entries"] for h in rep["hourly"])
    assert rep["recorded_minutes"] == 40
    assert rep["inside"]["peak"] > 0 and rep["inside"]["peak_at"]
    assert any(z["peak"] > 0 for z in rep["zones"]) and {z["id"] for z in rep["zones"]} == {"A", "B", "C"}
    assert {s["id"] for s in rep["subzones"]} == {"B1", "B2", "B3"}
    b = next(z for z in rep["zones"] if z["id"] == "B")
    assert b["busiest_hour"] in ("10:00-11:00", None) and b["peak_pct"] is not None
    # real-only view: the simulated scans don't count
    assert report.daily(conn, site, "2026-11-30")["entries"] == 0


def test_minutes_flagged_as_simulated_are_left_out_by_default(conn):
    site, _ = run_day(conn, minutes=5, sim_flag=True)
    assert report.daily(conn, site, "2026-11-30")["recorded_minutes"] == 0
    assert report.daily(conn, site, "2026-11-30", include_sim=True)["recorded_minutes"] == 5


def test_csv_exports_have_no_ids(conn):
    site, _ = run_day(conn, minutes=5)
    rows = list(csv.reader(io.StringIO(report.minutes_csv(conn, site, "2026-11-30", True))))
    assert rows[0][:3] == ["date", "time", "Inside the site"] and len(rows) == 6
    scans = report.scans_csv(conn, "2026-11-30", True)
    head = scans.splitlines()[0]
    assert head == "date,time,gate,scanner,direction,result,reason,saved offline"
    assert "T" not in "".join(line.split(",")[2] for line in scans.splitlines()[1:])   # gate ids only, no tickets


def test_old_history_is_pruned(conn):
    site, now = run_day(conn, minutes=2)
    report.prune(conn, now + timedelta(days=report.HISTORY_DAYS + 1))
    assert conn.execute("SELECT COUNT(*) FROM zone_history").fetchone()[0] == 0


def test_report_api(client):
    r = client.get("/api/report")
    assert r.status_code == 200 and "hourly" in r.json() and len(r.json()["hourly"]) == 24
    assert client.get("/api/report?date=yesterday").status_code == 400
    c = client.get("/api/report/minutes.csv?date=2026-11-30")
    assert c.status_code == 200 and "attachment" in c.headers["content-disposition"]
    assert client.get("/api/report/scans.csv").status_code == 200
