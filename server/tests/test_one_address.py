"""All sites on one address: /campus/..., /jaigarh/... Each keeps its own data, and nothing leaks between them."""
import json

import pytest

from app import config

IDS = ["jaigarh", "chittorgarh", "campus", "office", "demofort"]


@pytest.fixture
def many(monkeypatch, tmp_path):
    """The whole server with every site, on throw-away databases."""
    from fastapi.testclient import TestClient
    from app.main import app
    listed = [s | {"db": str(tmp_path / s["db"])} for s in config.listed_sites()]
    monkeypatch.setattr(config, "ALL_SITES", True)
    monkeypatch.setattr(config, "listed_sites", lambda: listed)
    with TestClient(app, base_url="https://192.168.1.50:8080") as c:
        yield c


def test_one_list_with_every_site(many):
    d = many.get("/api/sites").json()
    assert [s["id"] for s in d["sites"]] == IDS and d["current"] is None
    for s in d["sites"]:
        assert s["path"] == f"/{s['id']}" and s["name"] and s["tagline"]
        assert many.get(s["path"] + "/api/site").json()["site"]["id"] == s["id"]
        assert many.get(s["image"]).status_code == 200
        for page in ("/visitor/", "/manager/", "/scanner/", "/setup/", "/manager/report.html"):
            assert many.get(s["path"] + page).status_code == 200, s["path"] + page
    assert many.get("/campus/api/sites").json()["current"] == "campus"
    assert many.get("/api/health").json()["sites"] == IDS


def test_sites_do_not_share_visitors_tickets_or_actions(many):
    vid = "v_one_address_1"
    many.post("/campus/api/visitors", json={"id": vid})
    qr = many.post("/campus/api/tickets", json={"visitor_id": vid}).json()["qr"]
    assert many.post("/jaigarh/api/tickets", json={"visitor_id": vid}).status_code == 404
    # a pass from one site doesn't open another, although all sites sign with the same key
    r = many.post("/jaigarh/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": qr}).json()
    assert r["result"] == "rejected"
    r = many.post("/campus/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": qr}).json()
    assert r["result"] == "accepted" and "Campus Live" in r["message"]
    assert many.get("/campus/api/occupancy").json()["inside_now"] == 1
    assert many.get("/jaigarh/api/occupancy").json()["inside_now"] == 0
    many.post("/campus/api/actions", json={"kind": "emergency"})
    assert many.get("/campus/api/crowd").json()["emergency"]
    assert many.get("/jaigarh/api/crowd").json()["emergency"] is None


def test_addresses_without_a_site(many):
    assert many.get("/api/site").status_code == 404
    assert many.post("/api/visitors", json={"id": "v_nowhere_1"}).status_code == 404
    r = many.get("/visitor/", follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"] == "/"
    assert many.get("/visitor/sw.js").status_code == 404
    assert many.get("/campus", follow_redirects=False).headers["location"] == "/campus/visitor/"
    assert many.get("/nosuchsite/api/site").status_code == 404
    assert many.get("/").status_code == 200


def test_links_and_codes_carry_the_site(many):
    url = many.get("/campus/api/monuments/M02/plaque-url").json()["url"]
    assert url == "https://192.168.1.50:8080/campus/visitor/?plaque=M02#/monument/M02"
    m = many.get("/office/visitor/manifest.webmanifest").json()
    assert m["start_url"] == m["scope"] == "/office/visitor/" and m["short_name"] == "Office Floor"
    assert many.get("/campus/api/server-addresses").json()["qr_base"].endswith(":8080/campus")
    # a folder address without its last slash keeps the site
    r = many.get("/campus/manager", follow_redirects=False)
    assert r.headers["location"].endswith("/campus/manager/")
    assert many.get("/campus/visitor/visitor.js").headers["cache-control"] == "no-cache"


def test_site_ids_are_usable_in_addresses():
    ids = [json.loads((config.DATA_DIR / s["site_file"]).read_text(encoding="utf-8"))["site"]["id"]
           for s in config.listed_sites()]
    assert ids == [s["id"] for s in config.listed_sites()]
    assert not set(ids) & {"api", "static", "visitor", "manager", "scanner", "setup", "start"}
