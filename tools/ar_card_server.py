"""Developer helper: serve demo/web and save the compiled AR card.

    .venv\\Scripts\\python tools\\ar_card_server.py        then open http://localhost:8099/visitor/ar/compile.html

compile.html turns card.png into the camera target and POSTs it here; it is saved as web/visitor/ar/card.mind.
Only needed again if the card design changes (tools/make_ar_card.py).
"""
import functools
import http.server
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
TARGET = WEB / "visitor" / "ar" / "card.mind"


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # same URLs as the site server: /static/shared/... is web/shared/...
        if path.startswith("/static/shared/"):
            path = path[len("/static"):]
        return super().translate_path(path)

    def do_POST(self):
        if self.path != "/save-card-mind":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length", 0))
        TARGET.write_bytes(self.rfile.read(n))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(f"saved {n} bytes".encode())


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", 8099), functools.partial(Handler, directory=str(WEB))).serve_forever()
