"""python art/street/build.py NAME [--pack] [--far]     NAME: cg_28 (28-30 Greene Street) or bs_72 (72-76). --far: only the coarse model anew, the near one and its light map stay.
Writes out/O3/build/NAME.glb and NAME-far.glb; with --pack also packed to public/street. The light map of a front belongs to exactly this model: whoever packs it again bakes it again.
Then through the queue: blender -b --factory-startup -P art/street/proof.py   writes art/street/bake/proof.blend for the light bake. Owner: O3."""
import importlib, json, os, subprocess, sys
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); root = os.path.dirname(os.path.dirname(here))
from borrow import borrow
from glb import write

FRONT, ATLAS = 7.62, 2048
STUFF = ['iron', 'sash', 'slate', 'brass', 'steel', 'glass', 'room', 'lamp']
# where the front begins in its block, and the module that models it; all stand on the right side
FRONTS = {'cg_28': (91.2, 'front28'), 'bs_72': (84.6, 'front72')}
AT = FRONTS['cg_28'][0]
def three_at(at): return lambda p: np.stack([FRONT - p[:, 2], p[:, 1], -(at + p[:, 0])], 1)
three = three_at(AT)
density = lambda y: 60 if y < 5.7 else 30

def meshes(lod, name='cg_28'):
    at, module = FRONTS[name]; model = importlib.import_module(module); place = three_at(at); k = model.build(lod); k, lamps = k if isinstance(k, tuple) else (k, []); scale = k.pack(density, ATLAS); out = []
    for s in STUFF:
        m = k.mesh(s, place, True, density, ATLAS)
        if m and s == 'room':   # place and direction back in the frame of the front
            corner = m['f'].reshape(-1); p = m['v'][corner]; n = m['n']; e = model.light(np.stack([-p[:, 2] - at, p[:, 1], FRONT - p[:, 0]], 1), np.stack([-n[:, 2], n[:, 1], -n[:, 0]], 1), lamps)
            m = dict(v=p, f=np.arange(len(corner)).reshape(-1, 4), n=n, uv=m['uv'][corner], uv2=m['uv2'][corner], c=m['c'][corner] * e[:, None])
        if m: out.append((f'{name}_{s}', s, m))
    return out, lamps, scale
if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else ''
    if name not in FRONTS: sys.exit(__doc__)
    os.makedirs(os.path.join(root, 'out/O3/build'), exist_ok=True); pack = '--pack' in sys.argv
    fine = {}
    for lod, tag in [(2, ''), (0, '-far')]:
        ms, lamps, scale = meshes(lod, name)
        if lod: fine = {stuff: m for _, stuff, m in ms}
        else: ms = [(n, stuff, borrow(m, fine[stuff]) if stuff in fine and stuff not in ('room', 'lamp') else m) for n, stuff, m in ms]
        if lod and '--far' in sys.argv: continue
        raw = os.path.join(root, f'out/O3/build/{name}{tag}.glb'); n, size = write(raw, ms); packed = os.path.join(root, 'public/street' if pack else 'out/O3/build', f'{name}{tag}{"" if pack else ".packed"}.glb')
        subprocess.run(['node', os.path.join(root, 'node_modules/@gltf-transform/cli/bin/cli.js'), 'meshopt', raw, packed, '--quantize-position', '16', '--quantize-normal', '10', '--quantize-texcoord', '14'], check=True, stdout=subprocess.DEVNULL)
        print(name + (tag or ' near'), n, 'triangles', round(size / 1e6, 2), 'MB raw', round(os.path.getsize(packed) / 1e6, 2), 'MB packed, light map scale %.2f' % scale)
        if lamps and pack: json.dump(lamps, open(os.path.join(here, f'{name}.lamps.json'), 'w'), indent=0)
    if pack: subprocess.run(['node', os.path.join(here, 'onegrid.mjs'), name] + (['--far'] if '--far' in sys.argv else []), cwd=root, check=True)
