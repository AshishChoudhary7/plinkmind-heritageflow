"""Jaigarh Fort and Chittorgarh Fort: zones and gate from the site sketches, walkable paths, their own district guide."""
import json
import random
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import config, crowd, db
from app import tickets as tk
from app.simulator import Simulator
from app.walkers import shortest_path

FORTS = {"jaigarh": {"A": 500, "B": 600, "C": 300, "D": 300},
         "chittorgarh": {"A": 400, "B": 300, "C": 200}}
START = datetime.fromisoformat("2026-11-24T10:00:00+05:30")


@pytest.mark.parametrize("fort", FORTS)
def test_fort_file_is_valid(fort):
    data = json.loads((config.DATA_DIR / f"{fort}.json").read_text(encoding="utf-8"))
    db.validate_site(data)
    assert {z["id"]: z["capacity"] for z in data["zones"]} == FORTS[fort]
    assert [g["id"] for g in data["gates"]] == ["G1"]
    assert data["site"]["features"] == {"explore": True, "ar": True}


@pytest.mark.parametrize("fort", FORTS)
def test_every_stop_reachable_from_the_gate_and_inside_its_zone(conn, fort):
    db.load_site(conn, config.DATA_DIR / f"{fort}.json")
    site = db.site_bundle(conn)
    zones = {z["id"]: z for z in site["zones"]}
    gate = site["gates"][0]
    for m in site["monuments"]:
        assert shortest_path(site["paths"], gate["node"], m["node"])[-1] == m["node"], m["id"]
        assert crowd.point_in_polygon(m["x"], m["y"], zones[m["zone_id"]]["polygon"]), m["id"]


@pytest.mark.parametrize("fort", FORTS)
def test_simulated_crowd_fills_every_zone(conn, fort):
    db.load_site(conn, config.DATA_DIR / f"{fort}.json")
    site = db.site_bundle(conn)
    sim = Simulator(conn, tk.Signer(), site, random.Random(5))
    now = START
    sim.start(now)
    for _ in range(400):
        now += timedelta(seconds=1)
        sim.tick(now)
    zones = crowd.zone_estimates(conn, now, site)
    assert all(z["count"] > 0 for z in zones), zones


def test_each_site_gets_its_own_district_guide(conn, monkeypatch):
    from app import main
    for fort, district in (("jaigarh", "Jaipur"), ("chittorgarh", "Chittorgarh")):
        monkeypatch.setattr(config, "SITE_FILE", config.DATA_DIR / f"{fort}.json")
        with TestClient(main.app) as c:
            g = c.get("/api/explore").json()
        assert g["district"] == district
        items = [g["odop"], *g["gi_crafts"], *g["listings"]]
        assert all(i.get("kind") or i.get("kinds") for i in items)        # every item can be filtered


def test_office_floor_prototype(conn):
    """Six sections of 10 (purple is part of the open hall), one entrance, every marker reachable and inside its section."""
    data = json.loads((config.DATA_DIR / "office.json").read_text(encoding="utf-8"))
    db.validate_site(data)
    assert len(data["zones"]) == 6 and all(z["capacity"] == 10 for z in data["zones"])
    db.load_site(conn, config.DATA_DIR / "office.json")
    site = db.site_bundle(conn)
    zones = {z["id"]: z for z in site["zones"]}
    for m in site["monuments"]:
        assert shortest_path(site["paths"], "E01", m["node"])[-1] == m["node"], m["id"]
        assert crowd.point_in_polygon(m["x"], m["y"], zones[m["zone_id"]]["polygon"]), m["id"]
    sim = Simulator(conn, tk.Signer(), site, random.Random(2))
    now = START
    sim.start(now)
    for _ in range(600):
        now += timedelta(seconds=1)
        sim.tick(now)
    inside = sum(z["count"] for z in crowd.zone_estimates(conn, now, site))
    assert 0 < inside <= 70          # a normal day stays around the floor's size, not hundreds
