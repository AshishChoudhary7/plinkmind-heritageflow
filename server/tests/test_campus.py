"""The campus site: three zones (one with buildings B1-B3), two shared gates, counting from tracking."""
import json
import random
from datetime import datetime, timedelta

import pytest

from app import config, crowd, db
from app import tickets as tk
from app.simulator import Simulator
from app.walkers import shortest_path

CAMPUS = config.DATA_DIR / "campus.json"
START = datetime.fromisoformat("2026-11-23T10:00:00+05:30")


@pytest.fixture
def campus(conn):
    db.load_site(conn, CAMPUS)
    site = db.site_bundle(conn)
    sim = Simulator(conn, tk.Signer(), site, random.Random(3))
    clock = {"now": START}

    def run(seconds):
        for _ in range(seconds):
            clock["now"] += timedelta(seconds=1)
            sim.tick(clock["now"])

    return conn, site, sim, clock, run


def test_campus_file_is_valid_with_agreed_capacities():
    data = json.loads(CAMPUS.read_text(encoding="utf-8"))
    db.validate_site(data)
    cap = {z["id"]: z["capacity"] for z in data["zones"]}
    assert cap == {"A": 300, "B": 500, "C": 300}
    assert sum(s["capacity"] for s in data["subzones"] if s["parent"] == "B") == 500
    assert {g["id"]: g["directions"] for g in data["gates"]} == {"G1": ["entry", "exit"], "G2": ["entry", "exit"]}
    assert data["site"]["gate_counting"] is True          # a phone scans passes at the gates (2026-11-28)


def test_every_building_reachable_from_both_gates(campus):
    _, site, *_ = campus
    for g in site["gates"]:
        for m in site["monuments"]:
            route = shortest_path(site["paths"], g["node"], m["node"])
            assert route[-1] == m["node"], (g["id"], m["id"])


def test_buildings_sit_inside_zone_b(campus):
    _, site, *_ = campus
    zone_b = next(z for z in site["zones"] if z["id"] == "B")
    for s in site["subzones"]:
        assert all(crowd.point_in_polygon(x, y, zone_b["polygon"]) for x, y in s["polygon"]), s["id"]


def test_sub_zone_with_unknown_parent_is_rejected():
    data = json.loads(CAMPUS.read_text(encoding="utf-8"))
    data["subzones"][0]["parent"] = "Z"
    with pytest.raises(db.SiteDataError, match="unknown parent"):
        db.validate_site(data)


def test_simulation_uses_the_campus_gates_and_fills_buildings(campus):
    conn, site, sim, clock, run = campus
    sim.start(clock["now"])
    run(30)
    used = {r["scanner_id"] for r in conn.execute("SELECT DISTINCT scanner_id FROM scans")}
    assert used <= {"SC1", "SC2"} and used
    snap = crowd.dashboard(conn, site, clock["now"], update=False)
    assert snap["gate_counting"] is True
    assert snap["tracked_now"] == sum(z["count"] for z in snap["zones"]) > 0
    subs = {s["id"]: s for s in snap["subzones"]}
    zone_b = next(z for z in snap["zones"] if z["id"] == "B")
    assert set(subs) == {"B1", "B2", "B3"}
    in_buildings = sum(s["count"] for s in subs.values())
    assert in_buildings <= zone_b["count"] and in_buildings >= 0.6 * zone_b["count"]   # most people are indoors


def test_event_rush_crowds_zone_b(campus):
    conn, site, sim, clock, run = campus
    sim.start(clock["now"])
    sim.set_scenario("festival_rush")
    run(150)
    zones = {z["id"]: z for z in crowd.zone_estimates(conn, clock["now"], site)}
    assert zones["B"]["level"] == "red"
    assert zones["B"]["pct"] > zones["A"]["pct"] and zones["B"]["pct"] > zones["C"]["pct"]


def test_visitors_see_building_levels_but_no_counts(campus):
    conn, site, sim, clock, run = campus
    sim.start(clock["now"])
    run(5)
    c = crowd.visitor_crowd(conn, site, clock["now"])
    assert {s["id"] for s in c["subzones"]} == {"B1", "B2", "B3"}
    assert all(set(s) == {"id", "parent", "name", "level", "pct"} for s in c["subzones"])


def test_fort_still_has_no_sub_zones(client):
    s = client.get("/api/site").json()
    assert s["subzones"] == [] and s["site"]["id"] == "demofort"
    assert client.get("/api/crowd").json()["subzones"] == []


def test_site_list_and_manifest_name_this_site(client):
    d = client.get("/api/sites").json()
    assert d["current"] == "demofort"
    assert [(x["id"], x["port"]) for x in d["sites"]] == [("demofort", 8080), ("campus", 8081),
                                                         ("jaigarh", 8082), ("chittorgarh", 8083),
                                                         ("office", 8084)]
    m = client.get("/visitor/manifest.webmanifest").json()
    assert m["short_name"] == "Heritage Fort"


def test_normal_day_stays_calm(campus):
    conn, site, sim, clock, run = campus
    sim.start(clock["now"])
    run(400)
    zones = crowd.zone_estimates(conn, clock["now"], site)
    assert all(z["level"] != "red" for z in zones), zones
