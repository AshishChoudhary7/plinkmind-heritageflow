"""One-way walkways: staff set them in the control room; visitor phones get them with the crowd info."""
from app import crowd, db


def test_one_way_needs_a_real_walkway_and_reaches_visitors(client):
    client.post("/api/demo/reset")
    site = client.get("/api/site").json()
    a, b = site["paths"]["edges"][0]
    far = next(n for n in site["paths"]["nodes"] if n not in (a, b)
               and [a, n] not in site["paths"]["edges"] and [n, a] not in site["paths"]["edges"])
    assert client.post("/api/actions", json={"kind": "one_way", "payload": {"from": a, "to": far}}).status_code == 400
    r = client.post("/api/actions", json={"kind": "one_way", "payload": {"from": b, "to": a}})
    assert r.status_code == 200
    vc = crowd.visitor_crowd(client.app.state.only.db, client.app.state.only.site, db.local_now())
    assert [(o["from"], o["to"]) for o in vc["one_way"]] == [(b, a)]
    assert vc["one_way"][0]["from_name"] == site["paths"]["nodes"][b]["name"]
    assert client.post(f"/api/actions/{r.json()['id']}/end").status_code == 200
    assert crowd.visitor_crowd(client.app.state.only.db, client.app.state.only.site, db.local_now())["one_way"] == []
