"""Make a .glb smaller for phones, with only Python + Pillow (no extra tools needed).

    .venv\\Scripts\\python tools\\slim_glb.py in.glb out.glb [--size-m 1.2]

What it does (all lossless to the eye for an unlit, textured model like a Sketchfab scan):
  - indices to 16-bit where a part has fewer than 65,536 points
  - drops normals when every material is unlit (KHR_materials_unlit), because nothing uses them
  - positions to 16-bit and texture coordinates to 16-bit (KHR_mesh_quantization, a standard glTF extension that
    three.js, Google Scene Viewer and Apple's converters read); each part gets a node transform to undo the scaling
  - PNG textures to JPEG
  - optionally scales the whole model so its widest side is --size-m metres (handy for AR: life-size-ish table model)
"""
import io
import json
import math
import struct
import sys
from pathlib import Path

from PIL import Image

FLOAT, USHORT, SHORT, UINT = 5126, 5123, 5122, 5125
COMP_SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
TYPE_N = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
FMT = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}


def read_glb(path):
    b = Path(path).read_bytes()
    clen = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + clen])
    blen = struct.unpack("<I", b[20 + clen:24 + clen])[0]
    return j, b[28 + clen:28 + clen + blen]


def read_accessor(j, bin_, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    n, comps = a["count"], TYPE_N[a["type"]]
    size = COMP_SIZE[a["componentType"]]
    stride = bv.get("byteStride", size * comps)
    start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    fmt = "<" + FMT[a["componentType"]] * comps
    return [struct.unpack_from(fmt, bin_, start + k * stride) for k in range(n)]


class Out:
    def __init__(self):
        self.bin = bytearray()
        self.views = []
        self.accessors = []

    def view(self, data, target=None, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data)}
        if target:
            v["target"] = target
        if stride:
            v["byteStride"] = stride
        self.bin += data
        self.views.append(v)
        return len(self.views) - 1

    def accessor(self, view, ctype, count, type_, normalized=False, mn=None, mx=None):
        a = {"bufferView": view, "componentType": ctype, "count": count, "type": type_}
        if normalized:
            a["normalized"] = True
        if mn is not None:
            a["min"], a["max"] = mn, mx
        self.accessors.append(a)
        return len(self.accessors) - 1


def mat_mul(a, b):        # column-major 4x4
    return [sum(a[r + 4 * k] * b[k + 4 * c] for k in range(4)) for c in range(4) for r in range(4)]


def node_matrix(n):
    if "matrix" in n:
        return list(n["matrix"])
    t = n.get("translation", [0, 0, 0]); q = n.get("rotation", [0, 0, 0, 1]); s = n.get("scale", [1, 1, 1])
    x, y, z, w = q
    r = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
         2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
         2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]
    return [r[0] * s[0], r[1] * s[0], r[2] * s[0], 0, r[3] * s[1], r[4] * s[1], r[5] * s[1], 0,
            r[6] * s[2], r[7] * s[2], r[8] * s[2], 0, t[0], t[1], t[2], 1]


def main(src, dst, size_m=None):
    j, bin_ = read_glb(src)
    out = Out()
    unlit = all("KHR_materials_unlit" in m.get("extensions", {}) for m in j.get("materials", [])) and j.get("materials")
    mesh_dequant = {}      # mesh index -> (offset, scale) per axis, applied on the mesh's node

    for mi, mesh in enumerate(j["meshes"]):
        if len(mesh["primitives"]) != 1:
            sys.exit("this tool expects one primitive per mesh")
        pr = mesh["primitives"][0]
        pos = read_accessor(j, bin_, pr["attributes"]["POSITION"])
        mn = [min(p[k] for p in pos) for k in range(3)]
        mx = [max(p[k] for p in pos) for k in range(3)]
        off = [(mn[k] + mx[k]) / 2 for k in range(3)]
        half = max(max((mx[k] - mn[k]) / 2 for k in range(3)), 1e-9)
        mesh_dequant[mi] = (off, half)
        q = bytearray()
        for p in pos:     # normalized SHORT in -1..1, padded to 4 components (glTF alignment rule for SHORT VEC3)
            q += struct.pack("<hhhh", *[max(-32767, min(32767, round((p[k] - off[k]) / half * 32767))) for k in range(3)], 0)
        qmin = [round((mn[k] - off[k]) / half * 32767) / 32767 for k in range(3)]
        qmax = [round((mx[k] - off[k]) / half * 32767) / 32767 for k in range(3)]
        attrs = {"POSITION": out.accessor(out.view(bytes(q), 34962, 8), SHORT, len(pos), "VEC3", True, qmin, qmax)}
        if "TEXCOORD_0" in pr["attributes"]:
            uv = read_accessor(j, bin_, pr["attributes"]["TEXCOORD_0"])
            # wrap into 0..1 keeps REPEAT sampling identical as long as each triangle stays in one tile; check that
            lo, hi = min(min(t) for t in uv), max(max(t) for t in uv)
            if lo < -1e-4 or hi > 1 + 1e-4:
                attrs["TEXCOORD_0"] = out.accessor(out.view(struct.pack(f"<{len(uv) * 2}f", *[c for t in uv for c in t]), 34962),
                                                   FLOAT, len(uv), "VEC2")
            else:
                d = struct.pack(f"<{len(uv) * 2}H", *[max(0, min(65535, round(c * 65535))) for t in uv for c in t])
                attrs["TEXCOORD_0"] = out.accessor(out.view(d, 34962), USHORT, len(uv), "VEC2", True)
        if "NORMAL" in pr["attributes"] and not unlit:
            nrm = read_accessor(j, bin_, pr["attributes"]["NORMAL"])
            attrs["NORMAL"] = out.accessor(out.view(struct.pack(f"<{len(nrm) * 3}f", *[c for t in nrm for c in t]), 34962),
                                           FLOAT, len(nrm), "VEC3")
        idx = [i[0] for i in read_accessor(j, bin_, pr["indices"])]
        if len(pos) < 65536:
            ia = out.accessor(out.view(struct.pack(f"<{len(idx)}H", *idx), 34963), USHORT, len(idx), "SCALAR")
        else:
            ia = out.accessor(out.view(struct.pack(f"<{len(idx)}I", *idx), 34963), UINT, len(idx), "SCALAR")
        pr["attributes"] = attrs
        pr["indices"] = ia

    # each mesh node gets the transform that undoes the 16-bit scaling (meshes here are used by exactly one node)
    users = {}
    for ni, n in enumerate(j["nodes"]):
        if "mesh" in n:
            users.setdefault(n["mesh"], []).append(ni)
    for mi, nodes in users.items():
        off, half = mesh_dequant[mi]
        for ni in nodes:
            n = j["nodes"][ni]
            local = [half, 0, 0, 0, 0, half, 0, 0, 0, 0, half, 0, off[0], off[1], off[2], 1]
            n["matrix"] = mat_mul(node_matrix(n), local)
            for k in ("translation", "rotation", "scale"):
                n.pop(k, None)

    # textures: PNG -> JPEG
    for img in j.get("images", []):
        bv = j["bufferViews"][img["bufferView"]]
        raw = bin_[bv.get("byteOffset", 0):bv.get("byteOffset", 0) + bv["byteLength"]]
        im = Image.open(io.BytesIO(raw))
        if im.mode in ("RGBA", "LA") and im.getextrema()[-1][0] < 255:
            data, mime = raw, img.get("mimeType", "image/png")          # real transparency: keep the PNG
        else:
            buf = io.BytesIO()
            im.convert("RGB").save(buf, "JPEG", quality=86, optimize=True, progressive=False)
            data, mime = buf.getvalue(), "image/jpeg"
        img["bufferView"] = out.view(data)
        img["mimeType"] = mime

    # optional: scale the whole model so its widest side is size_m metres
    if size_m:
        def walk(ni, parent):
            m = mat_mul(parent, node_matrix(j["nodes"][ni]))
            pts = []
            if "mesh" in j["nodes"][ni]:
                pr = j["meshes"][j["nodes"][ni]["mesh"]]["primitives"][0]
                a = out.accessors[pr["attributes"]["POSITION"]]
                for x in (a["min"][0], a["max"][0]):
                    for y in (a["min"][1], a["max"][1]):
                        for z in (a["min"][2], a["max"][2]):
                            pts.append([sum(m[r + 4 * c] * v for c, v in enumerate((x, y, z, 1))) for r in range(3)])
            for c in j["nodes"][ni].get("children", []):
                pts += walk(c, m)
            return pts
        roots = j["scenes"][j.get("scene", 0)]["nodes"]
        ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
        pts = [p for r in roots for p in walk(r, ident)]
        lo = [min(p[k] for p in pts) for k in range(3)]
        hi = [max(p[k] for p in pts) for k in range(3)]
        widest = max(hi[0] - lo[0], hi[2] - lo[2])
        s = size_m / widest
        # sit the model on the floor (y = 0), centred on x/z
        cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
        wrapper = {"name": "fit", "matrix": [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, -lo[1] * s, -cz * s, 1],
                   "children": roots}
        j["nodes"].append(wrapper)
        j["scenes"][j.get("scene", 0)]["nodes"] = [len(j["nodes"]) - 1]
        print(f"model was {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f} units; scaled to {size_m} m wide")

    j["accessors"], j["bufferViews"] = out.accessors, out.views
    j["buffers"] = [{"byteLength": len(out.bin)}]
    ext = set(j.get("extensionsUsed", [])) | {"KHR_mesh_quantization"}
    j["extensionsUsed"] = sorted(ext)
    j["extensionsRequired"] = sorted(set(j.get("extensionsRequired", [])) | {"KHR_mesh_quantization"})
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    while len(out.bin) % 4:
        out.bin.append(0)
    total = 12 + 8 + len(js) + 8 + len(out.bin)
    Path(dst).write_bytes(struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(js), 0x4E4F534A) + js
                          + struct.pack("<II", len(out.bin), 0x004E4942) + bytes(out.bin))
    print(f"{Path(src).stat().st_size / 1048576:.2f} MB -> {Path(dst).stat().st_size / 1048576:.2f} MB")


if __name__ == "__main__":
    args = sys.argv[1:]
    size = None
    if "--size-m" in args:
        i = args.index("--size-m"); size = float(args[i + 1]); del args[i:i + 2]
    if len(args) != 2:
        sys.exit(__doc__)
    main(args[0], args[1], size)
