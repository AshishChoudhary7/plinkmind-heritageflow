# Test bench for the camera features

Plays film of a scan as if it came from an iPhone, and measures how firmly the rebuilt wall stands. The scan's own track is the truth.

1. Unpack a Stray Scanner recording (not in the repository, see `docs/CONTINUE.md`) and cut clips from it. For the office recording `0568776679`:

   ```powershell
   .venv\Scripts\python tools\ar_bench\clips.py <folder> walk=8000-8600 pod=10150-10450 around=10100-11130
   ```
2. `.venv\Scripts\python tools\ar_bench\serve.py`, then open `http://127.0.0.1:8197/stick.html` and its console:

   ```js
   await scale("slam", "loop", { noise: 1 })     // web/visitor/ar/slam.js
   await scale("old", "loop", { noise: 1 })      // track.js alone, every answer moves the wall
   await axes("loop", 0, 215)                     // measured movement / true movement: right, up, forward
   ```

- `cm`: distance of the drawn wall from where it usually stands (half the time under / 9 of 10 under / worst). `per s`: how far it moves in a second.
- `noise: 1` makes the server's answers as unsteady as in the first real iPhone test. `stopAsking: 215` stops asking the server after that picture.
- `phone.js` turns the page it is loaded into into a pretend iPhone, to try `rebuild.html` or `guide.html` with a clip.
