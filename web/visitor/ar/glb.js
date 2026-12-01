// Minimal .glb loader for three.js: enough for scanned/unlit models such as the Sketchfab castle (meshes with
// positions, texture coordinates, optional normals, 16-bit indices, one texture each), including the compact
// number storage of KHR_mesh_quantization. Returns a THREE.Group with the glTF node hierarchy.
import * as THREE from "three";

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export async function loadGLB(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`model not found (${res.status})`);
  const buf = await readWithProgress(res, onProgress);
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("not a .glb file");
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.slice(binStart, binStart + dv.getUint32(20 + jsonLen, true));

  const attr = (i) => {
    const a = gltf.accessors[i], bv = gltf.bufferViews[a.bufferView];
    const T = COMP[a.componentType], n = N[a.type], size = T.BYTES_PER_ELEMENT;
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const stride = bv.byteStride || 0;
    if (stride && stride !== size * n) {               // interleaved / padded (e.g. 16-bit positions padded to 4)
      const arr = new T(bin, bv.byteOffset || 0, bv.byteLength / size);
      const ib = new THREE.InterleavedBuffer(arr, stride / size);
      return new THREE.InterleavedBufferAttribute(ib, n, (a.byteOffset || 0) / size, !!a.normalized);
    }
    return new THREE.BufferAttribute(new T(bin, off, a.count * n), n, !!a.normalized);
  };

  const textures = await Promise.all((gltf.textures || []).map(async (t) => {
    const img = gltf.images[t.source], bv = gltf.bufferViews[img.bufferView];
    const blob = new Blob([new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength)], { type: img.mimeType });
    // glTF images are used as stored (no vertical flip), same as three.js's own glTF loader
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: "none" }).catch(() => null);
    const tex = bmp ? new THREE.Texture(bmp) : await new THREE.TextureLoader().loadAsync(URL.createObjectURL(blob));
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }));

  const materials = (gltf.materials || [{}]).map((m) => {
    const pbr = m.pbrMetallicRoughness || {};
    const map = pbr.baseColorTexture ? textures[gltf.textures ? pbr.baseColorTexture.index : 0] : null;
    const color = new THREE.Color().fromArray(pbr.baseColorFactor || [1, 1, 1]);
    const side = m.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
    return m.extensions?.KHR_materials_unlit
      ? new THREE.MeshBasicMaterial({ map, color, side })
      : new THREE.MeshStandardMaterial({ map, color, side, metalness: pbr.metallicFactor ?? 1, roughness: pbr.roughnessFactor ?? 1 });
  });

  const meshes = gltf.meshes.map((m) => {
    const g = new THREE.Group();
    for (const p of m.primitives) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", attr(p.attributes.POSITION));
      if (p.attributes.TEXCOORD_0 != null) geo.setAttribute("uv", attr(p.attributes.TEXCOORD_0));
      if (p.attributes.NORMAL != null) geo.setAttribute("normal", attr(p.attributes.NORMAL));
      if (p.indices != null) geo.setIndex(attr(p.indices));
      geo.computeBoundingSphere();
      g.add(new THREE.Mesh(geo, materials[p.material ?? 0]));
    }
    return g;
  });

  const build = (i) => {
    const n = gltf.nodes[i];
    const o = n.mesh != null ? meshes[n.mesh].clone() : new THREE.Group();
    if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); }
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    (n.children || []).forEach((c) => o.add(build(c)));
    return o;
  };
  const root = new THREE.Group();
  gltf.scenes[gltf.scene || 0].nodes.forEach((i) => root.add(build(i)));
  root.userData.credit = gltf.asset?.extras ? `${gltf.asset.extras.title} by ${gltf.asset.extras.author}` : "";
  return root;
}

async function readWithProgress(res, onProgress) {
  const total = +res.headers.get("content-length") || 0;
  if (!res.body || !onProgress) return res.arrayBuffer();
  const reader = res.body.getReader();
  const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress(total ? got / total : null, got);
  }
  const out = new Uint8Array(got); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}
