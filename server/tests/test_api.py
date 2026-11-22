def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["site"] == "demofort"


def test_site_bundle(client):
    body = client.get("/api/site").json()
    assert body["site"]["name"] == "Heritage Fort"
    assert [z["id"] for z in body["zones"]] == ["A", "B", "C"]
    assert body["gates"][0]["directions"] == ["entry", "exit"]
    assert len(body["monuments"]) == 10 and len(body["places"]) == 20
    assert isinstance(body["places"][0]["inside_site"], bool)


def test_web_apps_are_served(client):
    for path in ("/visitor/", "/manager/", "/scanner/", "/static/shared/base.css"):
        assert client.get(path).status_code == 200, path


def test_root_goes_to_visitor_app(client):
    r = client.get("/", follow_redirects=False)
    assert r.headers["location"] == "/visitor/"
