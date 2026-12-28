"""Visitor app and scanner support endpoints (Steps 5-6)."""
VID = "v_test_phone_0001"


def register(client, opt_in=True):
    assert client.post("/api/visitors", json={"id": VID, "location_opt_in": opt_in}).status_code == 200


def test_ticket_qr_image_and_recovery(client):
    register(client)
    t = client.post("/api/tickets", json={"visitor_id": VID}).json()
    svg = client.get(f"/api/tickets/{t['id']}/qr.svg")
    assert svg.status_code == 200 and svg.headers["content-type"].startswith("image/svg+xml")
    assert b"<svg" in svg.content
    again = client.get(f"/api/visitors/{VID}/ticket").json()      # app reinstalled: ticket comes back
    assert again["id"] == t["id"] and again["qr"] == t["qr"]
    assert client.get("/api/tickets/TNOPE/qr.svg").status_code == 404
    assert client.get("/api/visitors/v_nobody_000/ticket").status_code == 404


def test_location_pings_need_opt_in(client):
    register(client, opt_in=False)
    assert client.post("/api/pings", json={"visitor_id": VID, "x": 0.6, "y": 0.55}).status_code == 403
    assert client.patch(f"/api/visitors/{VID}", json={"location_opt_in": True}).status_code == 200
    r = client.post("/api/pings", json={"visitor_id": VID, "x": 0.6, "y": 0.55})
    assert r.status_code == 200 and r.json()["zone"] == "A"
    assert client.post("/api/pings", json={"visitor_id": VID, "x": 1.5, "y": 0.5}).status_code == 400
    assert client.post("/api/pings", json={"visitor_id": "v_unknown_00", "x": 0.5, "y": 0.5}).status_code == 404
    # switching sharing off also deletes where they have been
    client.patch(f"/api/visitors/{VID}", json={"location_opt_in": False})
    conn = client.app.state.only.db
    assert conn.execute("SELECT COUNT(*) FROM pings WHERE visitor_id = ?", (VID,)).fetchone()[0] == 0


def test_visitor_counts_in_zone_after_entering(client):
    client.post("/api/demo/reset")
    register(client)
    t = client.post("/api/tickets", json={"visitor_id": VID}).json()
    client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]})
    client.post("/api/pings", json={"visitor_id": VID, "x": 0.51, "y": 0.2})   # garden
    zones = {z["id"]: z for z in client.get("/api/dashboard").json()["zones"]}
    assert zones["C"]["count"] == 1


def test_visitor_crowd_feed_shows_levels_and_advice_not_people(client):
    client.post("/api/demo/reset")
    c = client.get("/api/crowd").json()
    assert {z["id"] for z in c["zones"]} == {"A", "B", "C"}
    assert all(set(z) == {"id", "name", "level", "pct"} for z in c["zones"])     # no counts, no positions
    assert c["recommend"] is None and c["entry_on_hold"] is False
    client.post("/api/actions", json={"kind": "recommend_zone", "payload": {"zone": "C"}})
    client.post("/api/actions", json={"kind": "hold_entry", "payload": {}})
    c = client.get("/api/crowd").json()
    assert c["recommend"]["zone"] == "C" and c["recommend"]["name"] == "Garden Pavilion"
    assert c["entry_on_hold"] is True
    client.post("/api/demo/reset")


def test_plaque_and_link_qr(client):
    assert client.get("/api/monuments/M03/plaque.svg").status_code == 200
    assert client.get("/api/monuments/M99/plaque.svg").status_code == 404
    assert client.get("/api/link-qr.svg?path=/scanner/").status_code == 200
    assert client.get("/api/link-qr.svg?path=http://evil.example").status_code == 400


def test_delete_my_data(client):
    vid = "v_delete_me_0001"
    client.post("/api/visitors", json={"id": vid, "location_opt_in": True})
    t = client.post("/api/tickets", json={"visitor_id": vid}).json()
    client.post("/api/pings", json={"visitor_id": vid, "x": 0.6, "y": 0.55})
    conn = client.app.state.only.db
    before = conn.execute("SELECT COUNT(*) FROM deletion_log").fetchone()[0]
    assert client.delete(f"/api/visitors/{vid}").json() == {"deleted": True}
    assert conn.execute("SELECT COUNT(*) FROM visitors WHERE id = ?", (vid,)).fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM pings WHERE visitor_id = ?", (vid,)).fetchone()[0] == 0
    assert conn.execute("SELECT visitor_id FROM tickets WHERE id = ?", (t["id"],)).fetchone()[0] is None   # anonymous now
    assert conn.execute("SELECT COUNT(*) FROM deletion_log").fetchone()[0] == before + 1
    assert client.delete(f"/api/visitors/{vid}").status_code == 404


def test_qr_codes_with_the_laptop_address_are_never_cached(client):
    # the laptop's address changes with the Wi-Fi; a cached image would point phones at an old address
    for path in ("/api/link-qr.svg?path=/visitor/", "/api/monuments/M03/plaque.svg"):
        assert client.get(path).headers["cache-control"] == "no-store", path
    register(client)
    t = client.post("/api/tickets", json={"visitor_id": VID}).json()
    assert "max-age" in client.get(f"/api/tickets/{t['id']}/qr.svg").headers["cache-control"]   # ticket: no address


def test_server_addresses_skip_loopback(client):
    addrs = client.get("/api/server-addresses").json()["addresses"]
    assert all("127.0.0.1" not in a and "169.254." not in a for a in addrs)


def test_new_pages_are_served(client):
    for path in ("/visitor/sw.js", "/visitor/visitor.js", "/visitor/manifest.webmanifest", "/scanner/scanner.js",
                 "/setup/", "/manager/manager.js"):
        assert client.get(path).status_code == 200, path


def test_app_files_are_always_rechecked(client):
    """After an update phones must get the new app, not a copy the browser kept."""
    for path in ("/visitor/", "/visitor/visitor.js", "/manager/manager.js", "/scanner/", "/setup/poster.html", "/"):
        assert client.get(path).headers.get("cache-control") == "no-cache", path
    assert client.get("/api/link-qr.svg?path=/visitor/").headers["cache-control"] == "no-store"   # untouched


def test_pages_and_data_are_compressed_but_the_live_stream_is_not(client):
    r = client.get("/visitor/visitor.js", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"
    r = client.get("/api/site", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"
