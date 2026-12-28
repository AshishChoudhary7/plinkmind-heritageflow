r"""Reference device client, and a hardware stand-in for bench tests. Standard library only, so it can be copied to a
Raspberry Pi or camera gateway and used as the start of a bridge script:

    from device_client import DeviceClient
    c = DeviceClient("https://192.168.1.10:8080/campus", key, ca="ca.crt")
    c.reading(count=42)              # occupancy sensor
    c.reading(**{"in": 3, "out": 1})     # door counter
    c.scan(qr_text, "entry")["open"]     # turnstile

Pretend to be a device (put its key in HF_DEVICE_KEY; tools/devices.py makes keys):

    .venv\Scripts\python tools\device_client.py https://localhost:8080/campus occupancy --low 20 --high 60 --ca certs\ca.crt
    .venv\Scripts\python tools\device_client.py http://127.0.0.1:8191 flow --count 10

Unlike the crowd simulator, this goes through the same HTTP door as real hardware. Its counts are recorded as real, so
use it on a test database, not on a live site.
"""
import argparse
import json
import os
import random
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid
from collections import deque
from datetime import datetime

BATCH = 500


class DeviceClient:
    def __init__(self, base: str, key: str, ca: str | None = None, timeout: float = 5, keep: int = 20_000):
        self.base, self.key, self.timeout = base.rstrip("/"), key, timeout
        self.ssl = ssl.create_default_context(cafile=ca) if self.base.startswith("https") else None
        self.waiting: deque = deque(maxlen=keep)     # readings not confirmed yet (in memory: lost if the device restarts)

    def _post(self, path: str, body: dict | None = None) -> dict:
        req = urllib.request.Request(self.base + path, data=json.dumps(body or {}).encode(), method="POST",
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {self.key}"})
        with urllib.request.urlopen(req, timeout=self.timeout, context=self.ssl) as r:
            return json.load(r)

    def reading(self, **values) -> dict | None:
        """Send a reading, plus any saved while the network was down. None = not delivered yet; it is kept and sent
        with the next one. The message_id stays the same, so nothing is counted twice."""
        self.waiting.append({"message_id": uuid.uuid4().hex, "at": datetime.now().astimezone().isoformat(), **values})
        answer = None
        while self.waiting:
            batch = [self.waiting[i] for i in range(min(BATCH, len(self.waiting)))]
            try:
                answer = self._post("/api/device/readings", {"readings": batch})
            except urllib.error.HTTPError as e:
                if e.code < 500:                     # wrong key or bad data: trying again won't help
                    raise
                return None
            except (urllib.error.URLError, OSError):
                return None
            for _ in batch:
                self.waiting.popleft()
        return answer

    def heartbeat(self) -> dict:
        return self._post("/api/device/heartbeat")

    def scan(self, qr: str, direction: str) -> dict:
        return self._post("/api/device/scan", {"qr": qr, "direction": direction})


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("base", help="the site's address, e.g. https://localhost:8080/campus")
    ap.add_argument("kind", choices=("occupancy", "flow", "gate"))
    ap.add_argument("--low", type=int, default=0, help="occupancy: lowest count")
    ap.add_argument("--high", type=int, default=50, help="occupancy: highest count")
    ap.add_argument("--every", type=float, default=5, help="seconds between messages")
    ap.add_argument("--count", type=int, default=0, help="stop after this many messages (0 = until Ctrl+C)")
    ap.add_argument("--ca", help="the site's ca.crt, for https with its own certificate")
    a = ap.parse_args()
    key = os.environ.get("HF_DEVICE_KEY")
    if not key:
        sys.exit("Put the device's key in the HF_DEVICE_KEY environment variable.")
    client = DeviceClient(a.base, key, a.ca)
    people, n = (a.low + a.high) // 2, 0
    try:
        while True:
            if a.kind == "gate":
                values, answer = {}, client.heartbeat()
            elif a.kind == "occupancy":
                people = max(a.low, min(a.high, people + random.randint(-4, 4)))
                values = {"count": people}
                answer = client.reading(**values)
            else:
                values = {"in": random.randint(0, 3), "out": random.randint(0, 2)}
                answer = client.reading(**values)
            print(values, "->", answer if answer else f"no connection, {len(client.waiting)} saved", flush=True)
            n += 1
            if a.count and n >= a.count:
                return
            time.sleep(a.every)
    except KeyboardInterrupt:
        pass
    except urllib.error.HTTPError as e:
        sys.exit(f"The server refused: {e.code} {e.read().decode(errors='replace')}")
    except (urllib.error.URLError, OSError) as e:
        sys.exit(f"No connection to {a.base}: {e}")


if __name__ == "__main__":
    main()
