"""Writes patches as a plain .glb: position, normal, uv in metres, uv2 for the light map, linear vertex colour. Owner: O3."""
import json, struct
import numpy as np

def weld(m):
    """One vertex for each different corner. Faces are quads, a flat pair of triangles each."""
    f = m['f'].reshape(-1); n = m['n']; full = np.concatenate([m['v'][f], n, m['uv'][f], m['uv2'][f], m['c'][f]], 1).astype(np.float32)
    key = np.round(full, 5); _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    q = inverse.reshape(-1, 4); tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); 
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    return full[first], tri.astype(np.uint32)

def write(path, meshes):
    """meshes: [(name, material, dict)]"""
    blob, views, accessors, out, nodes, mats = bytearray(), [], [], [], [], []
    def add(a, target, kind, comp, bounds=False):
        while len(blob) % 4: blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes())
        acc = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if a.ndim > 1 else a.size, type=kind)
        if bounds: acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        accessors.append(acc); return len(accessors) - 1
    total = 0
    for name, stuff, m in meshes:
        v, t = weld(m); total += len(t)
        prim = dict(attributes=dict(POSITION=add(v[:, 0:3].copy(), 34962, 'VEC3', 5126, True), NORMAL=add(v[:, 3:6].copy(), 34962, 'VEC3', 5126), TEXCOORD_0=add(v[:, 6:8].copy(), 34962, 'VEC2', 5126), TEXCOORD_1=add(v[:, 8:10].copy(), 34962, 'VEC2', 5126), COLOR_0=add(v[:, 10:13].copy(), 34962, 'VEC3', 5126)),
                    indices=add(t.reshape(-1), 34963, 'SCALAR', 5125), material=len(mats))
        mats.append(dict(name=stuff)); out.append(dict(name=name, primitives=[prim])); nodes.append(dict(name=name, mesh=len(out) - 1))
    doc = dict(asset=dict(version='2.0', generator='bluehour street kit'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=out, materials=mats, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob))); f.write(struct.pack('<II', len(j), 0x4E4F534A) + j); f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    return total, len(blob)
