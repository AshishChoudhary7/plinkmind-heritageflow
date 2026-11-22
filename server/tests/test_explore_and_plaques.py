"""District guide (Explore) data, plaque QR addresses, real-phone counts."""


def test_explore_jaipur(client):
    e = client.get("/api/explore").json()
    assert e["district"] == "Jaipur" and e["odop"]["product"] == "Blue Pottery"
    assert {g["name"] for g in e["gi_crafts"]} >= {"Blue Pottery of Jaipur", "Sanganeri Hand Block Printing"}
    assert len(e["listings"]) >= 5
    assert all(listing["verified"] is False for listing in e["listings"])     # demo: nothing claims to be verified


def test_plaque_url_never_points_phones_at_localhost(client, monkeypatch):
    monkeypatch.setenv("HF_PUBLIC_HOST", "192.168.1.50")
    url = client.get("/api/monuments/M03/plaque-url", headers={"host": "localhost:8080"}).json()["url"]
    assert url == "http://192.168.1.50:8080/visitor/?plaque=M03#/monument/M03"
    # opened from a phone on the Wi-Fi: keep the address it used
    url = client.get("/api/monuments/M03/plaque-url", headers={"host": "10.0.0.7:8080"}).json()["url"]
    assert url.startswith("http://10.0.0.7:8080/visitor/?plaque=M03")


def test_real_phones_counted_separately(client):
    client.post("/api/demo/reset")
    client.post("/api/visitors", json={"id": "v_real_phone_01"})
    t = client.post("/api/tickets", json={"visitor_id": "v_real_phone_01"}).json()
    client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]})
    occ = client.get("/api/occupancy").json()
    assert occ["inside_now"] == 1 and occ["inside_real"] == 1
    client.post("/api/demo/reset")
