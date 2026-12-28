"""Cuts test clips from a Stray Scanner recording: pictures, and where the phone really was (its own ARKit track).

    .venv\\Scripts\\python tools\\ar_bench\\clips.py <unpacked recording> walk=8000-8600 pod=10150-10450 around=10100-11130

Each clip is name=first-last, in pictures of rgb.mp4. "loop" is made from "pod": forward, back, and forward again.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "server"))
from app import look, look_import  # noqa: E402

rec, out = Path(sys.argv[1]), HERE / "clips"
out.mkdir(exist_ok=True)
clips = {k: range(*map(int, v.split("-"))) for k, v in (a.split("=") for a in sys.argv[2:])}
want, track = set().union(*clips.values()), look_import.poses(rec / "odometry.csv")
up = np.array([[0, -1.0, 0], [1, 0, 0], [0, 0, 1]])           # the film lies on its side
film, n, info = cv2.VideoCapture(str(rec / "rgb.mp4")), 0, {}
film.set(cv2.CAP_PROP_ORIENTATION_AUTO, 0)
while n <= max(want) and film.grab():
    if n in want:
        im = cv2.rotate(cv2.resize(film.retrieve()[1], (960, 720), interpolation=cv2.INTER_AREA), cv2.ROTATE_90_CLOCKWISE)
        cv2.imwrite(str(out / f"{n}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 86])
        c, r = look_import.ways(track[n]["pose"])["camera like OpenCV's"]
        info[n] = dict(n=n, c=[float(v) for v in c], q=look.quat(r @ up), f=track[n]["k"][0] / 1920)
    n += 1
found = {k: [info[i] for i in v if i in info] for k, v in clips.items()}
if "pod" in found:
    found["loop"] = found["pod"] + found["pod"][::-1] + found["pod"]
(out / "clips.json").write_text(json.dumps(found))
print({k: len(v) for k, v in found.items()})
