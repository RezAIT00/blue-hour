"""Queue once per set of changed shapes. 24 cosine-weighted rays at each
shading vertex, limited to 95 mm. Hash cache identifies unchanged parts.
The file format is written by yard.mjs.
"""
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from pathlib import Path
from time import monotonic
from math import pi,cos,sin,sqrt
start=monotonic()
base=Path('out/S2/yard')
def bake(name):
    with (base/(name+'.bin')).open('rb') as f:
        n,t=map(int,np.fromfile(f,'<u4',2))
        points=np.fromfile(f,'<f4',n*3).reshape(n,3)
        normals=np.fromfile(f,'<f4',n*3).reshape(n,3)
        faces=np.fromfile(f,'<u4',t*3).reshape(t,3)
    mesh=BVHTree.FromPolygons(points.tolist(),faces.tolist(),all_triangles=True)
    count=24
    ring=[]
    for j in range(count):
        r=sqrt((j+.5)/count)
        angle=2.39996323*j
        ring.append(Vector((r*cos(angle),r*sin(angle),sqrt(1-r*r))))
    z=Vector((0,0,1))
    tree=name.startswith('tree')
    values=[]
    for p,norm in zip(points.tolist(),normals.tolist()):
        normal=Vector(norm).normalized()
        rot=z.rotation_difference(normal)
        origin=Vector(p)+normal*.00071
        amount=0
        reach=1.18 if tree and p[1]>1.8 else .095
        for d in ring:
            hit,_,_,distance=mesh.ray_cast(origin,rot@d,reach)
            if hit is not None:
                amount+=(1-distance/reach)**(1 if reach>1 else 2)
        values.append(round(255*(1-(.965 if reach>1 else .74)*amount/count)))
    # Smooth a little within continuous areas. Sharp corners keep split normals.
    a=np.asarray(values)
    v=faces.ravel()
    for _ in range(2):
        total=np.bincount(v,weights=a[np.roll(faces,1,axis=1).ravel()],minlength=n)
        a=a*.83+.17*total/np.maximum(1,np.bincount(v,minlength=n))
    (base/(name+'.ao')).write_bytes(np.uint8(a+.5).tobytes())
    print(name,t,round(monotonic()-start,1),'s',flush=True)

for key in (base/'parts.txt').read_text().splitlines():
    if not (base/(key+'.ao')).exists():
        if monotonic()-start>135:
            print('Finish with another queued turn',flush=True)
            break
        bake(key)
