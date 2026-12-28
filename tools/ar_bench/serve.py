"""The test bench for the camera features: plays film of a scan as if it were an iPhone. See README.md.

    .venv\\Scripts\\python tools\\ar_bench\\serve.py            then open http://127.0.0.1:8197/stick.html
"""
import base64
import http.server
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1]
sys.path.insert(0, str(APP / "server"))
from app import look  # noqa: E402

MAP = look.Map.load(Path(sys.argv[1]) if len(sys.argv) > 1 else APP / "data/look/office/main/map.npz")


class Bench(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, path):
        path = path.split("?")[0]
        base = APP / "web/visitor" if path.startswith("/ar/") else HERE
        return str(base / path.lstrip("/"))

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "max-age=9999" if self.path.startswith("/clips/") else "no-store")
        super().end_headers()

    def do_POST(self):                      # where was this picture taken? The quick method, as in the app
        asked = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        pics = []
        for p in asked["pictures"]:
            pts, d, w, h, _ = look.features(base64.b64decode(p["jpeg"]), 1200)
            pics.append(dict(pts=pts, d=d, w=w, h=h, q=p["q"]))
        a = MAP.find(pics) or MAP.find(pics[-1:])
        a = a and (MAP.again(pics[-1], a["position"], a["turn"], a["focal"]) or a)
        out = {"found": False}
        if a:
            x, y, z = a["position"]
            out = dict(found=True, x=x, y=y, z=z, turn=a["turn"], focal=a["focal"], spots=MAP.spots(pics[-1], a["position"], a["turn"], a["focal"]))
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)


http.server.ThreadingHTTPServer(("127.0.0.1", 8197), Bench).serve_forever()
