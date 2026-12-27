"""Strip meshes in mm, with corresponding high and game surfaces for baking.
Run in Blender's background interpreter. +Y north, +Z up. The image origin is
top left. U follows the rotation and V follows the profile UP, even on the
rotated atlas islands (no tangent reflection).
"""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, sqrt
from pathlib import Path

ROOT = Path.cwd()
OUT = ROOT / 'out/S2'
OUT.mkdir(parents=True, exist_ok=True)
ART = ROOT / 'art/objects'
TAU = 2*pi
Z = np.array([0.,0.,1.])
X = np.array([1.,0.,0.])
Y = np.array([0.,1.,0.])

def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-12)

def frame(p):
    """One outer edge per circumference. Adjacent face directions get
    equal weight so the wide faces don't pull normals across rolled lips."""
    u = unit(np.roll(p,-1,axis=1)-p)
    v = unit(np.diff(p,axis=0))
    t = unit(u+np.roll(u,1,axis=1))
    b = unit(np.concatenate((v[:1],v))+np.concatenate((v,v[-1:])))
    return t, b, unit(np.cross(t,b))

def axis(yaw):
    return X*sin(yaw)-Y*cos(yaw)

class Casting:
    def __init__(self, name, lod, atlas=2048):
        self.name, self.lod = name,lod
        self.high = lod=='master'
        self.far = lod=='far'
        self.atlas = atlas
        self.p, self.f, self.uv, self.n, self.islands = [],[],[],[],{}
        self.used = 0
        self.tolerance = 2.9
        self.partial = set()

    def strip(self, key, p, rect, v=None, closed=False, rotate=False, repeat=1):
        # p is [profile row, radial column, xyz]. No duplicate wrap edge.
        m,n,_=p.shape
        t,b,normals=frame(p)
        if closed:
            normals[0]=normals[-1]=unit(normals[0]+normals[-1])
        if v is None:
            v = np.cumsum(np.r_[0,np.mean(np.linalg.norm(np.diff(p,axis=0),axis=-1),axis=1)])
            v /= v[-1]
        assert n%repeat==0
        u=np.arange(n//repeat+1)/(n//repeat)
        x,y,w,h=rect
        gutter=6
        if key is not None and not self.far and key not in self.islands:
            # Multiple sectors can share a single bake, e.g. four quadrants of a lamp foot.
            k=n//repeat
            if repeat>1:
                # Match the end of the baked sector to the actual end normals.
                # Wrapping both ends would interpolate across 90 degrees.
                k+=1
                self.partial.add(key)
            self.islands[key]=(p[:,:k],normals[:,:k],t[:,:k],v,rect,rotate)
        if self.high:
            self.p.append(p.reshape(-1,3))
            idx=(np.arange(m*n).reshape(m,n)+self.used)[:-1]
            j=np.roll(idx,-1,axis=1)
            self.f.append(np.stack((idx,j,j+n,idx+n),axis=-1).reshape(-1,4))
            self.used+=m*n
            return
        a,d=np.meshgrid(u,v)
        if rotate:
            a,d=d,1-a
        uv=np.stack(((x+gutter+(w-2*gutter)*a)/self.atlas,
                     1-(y+h-gutter-(h-2*gutter)*d)/self.atlas),axis=-1)
        idx=(np.arange(m*n).reshape(m,n)+self.used)[:-1]
        j=np.roll(idx,-1,axis=1)
        self.f.append(np.stack((idx,j,j+n,idx+n),axis=-1).reshape(-1,4))
        patch=np.stack((uv[:-1,:-1],uv[:-1,1:],uv[1:,1:],uv[1:,:-1]),axis=2)
        self.uv.append(np.tile(patch,(1,repeat,1,1)).reshape(-1,2))
        self.n.append(normals.reshape(-1,3))
        self.p.append(p.reshape(-1,3))
        self.used+=m*n

    def lathe(self,key,profile,rect,sides=48,origin=0,up=Z,radial=-Y,angle=-pi,
              ribs=0,shape=None,rotate=False,polygon=0,repeat=1,far_sides=None):
        """Profile sets (distance along axis, radius, optional flute depth).
        Negative and positive lips, a fillet, or an undercut all use one UV strip."""
        path=np.array([(*pair,0)[:3] for pair in profile],float)
        dist=np.cumsum(np.r_[0,np.linalg.norm(np.diff(path[:,:2],axis=0),axis=1)])
        dist/=dist[-1]
        n=sides
        if self.far:
            # Preserve V locations from the source even on the simplified profile.
            keep=[0]
            def simplify(i,j):
                if i+1>=j: return
                a=path[j,:2]-path[i,:2]
                delta=path[i+1:j,:2]-path[i,:2]
                gap=np.abs(delta[:,0]*a[1]-delta[:,1]*a[0])/max(.01,np.linalg.norm(a))
                k=np.argmax(gap)
                if gap[k] > self.tolerance:
                    simplify(i,i+1+k)
                    keep.append(i+1+k)
                    simplify(i+1+k,j)
            simplify(0,len(path)-1)
            keep.append(len(path)-1)
            path,dist=path[keep],dist[keep]
            n=far_sides or min(24,max(8,n//4))
            if polygon: n=polygon
        if self.high and key is not None:
            # Dense master also samples along straight stretches so that a
            # bolt shadow or a nozzle undercut can reach the middle of a face.
            n=max(n*3,120)
            if ribs: n=max(n,ribs*10)
            knots=[]
            for i in range(len(path)-1):
                steps=max(1,int(np.ceil(np.linalg.norm(path[i+1,:2]-path[i,:2])/3.)))
                knots.extend(np.linspace(dist[i],dist[i+1],steps,endpoint=False))
            knots.append(1.)
            path=np.array([np.interp(knots,dist,component) for component in path.T]).T
            dist=np.asarray(knots)
        th=angle+np.arange(n)[None,:]*TAU/n
        h,r,f=path[:,:,None].transpose(1,0,2)
        if polygon:
            # Put a narrow radius on both sides of each corner of the nut.
            sector=TAU/polygon
            if not self.far:
                fractions=np.array([-.044,.044,.13,.87,.956])
                stride=(24 if self.high else 4)
                arc=np.interp(np.arange(stride)/stride,np.arange(5)/4,fractions)
                th=angle+sector*(np.arange(polygon)[:,None]+arc).reshape(1,-1)
            a=(th-angle)%sector-sector/2
            r=r*np.cos(sector/2)/np.cos(a)
            if self.high: r=np.minimum(r,path[:,1,None]*.984)
        elif ribs:
            r = r + (0.5-0.5*np.cos(th*ribs))**1.35*f
        if shape: h,r=shape(h,r,th)
        d=np.cos(th)[...,None]*radial+np.sin(th)[...,None]*np.cross(up,radial)
        p=origin+up*h[...,None]+r[...,None]*d
        self.strip(key,p,rect,dist,rotate=rotate,repeat=repeat)

    def object(self):
        mesh=bpy.data.meshes.new(self.name+'-'+self.lod)
        mesh.from_pydata((np.concatenate(self.p)*.001).tolist(),[],np.concatenate(self.f).tolist())
        mesh.update()
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(obj)
        mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
        if not self.high:
            mesh.uv_layers.new(name='UVMap').data.foreach_set('uv',np.concatenate(self.uv).astype(np.float32).ravel())
            mesh.normals_split_custom_set_from_vertices(np.concatenate(self.n).tolist())
        mesh.update()
        print(self.lod,len(mesh.polygons)*2,'triangles',flush=True)
        return obj

def export_glb(obj,path):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
        export_yup=True,export_texcoords=True,export_normals=True,export_tangents=True,
        export_materials='NONE',export_animations=False,export_cameras=False,export_lights=False)

def sample(master, low):
    """Cosine-weighted, short visibility rays against the complete high mesh.
    Save the shared parameterisation and tangent frames for the final projection.
    Rays and stored positions are in mm. Hidden triangles take part in the bake.
    """
    p=np.concatenate(master.p).tolist()
    f=np.concatenate(master.f).tolist()
    k=len(p)
    p.extend([(-500,-500,0),(500,-500,0),(500,500,0),(-500,500,0)])
    f.append((k,k+1,k+2,k+3))
    bvh=BVHTree.FromPolygons(p,f)
    for key,(points,n,t,v,rect,rot) in master.islands.items():
        count=20
        weights=(np.arange(count)+0.5)/count
        a=np.arange(count)*2.39996323
        q=np.stack((np.cos(a)*np.sqrt(weights),np.sin(a)*np.sqrt(weights),np.sqrt(1-weights)),axis=1)
        tn=t.reshape(-1,3)
        nn=n.reshape(-1,3)
        bn=unit(np.cross(nn,tn))
        blocked=np.zeros(len(nn))
        for i,(x,y,z) in enumerate(q):
            rays=tn*x+bn*y+nn*z
            org=points.reshape(-1,3)+nn*.26
            hits=[bvh.ray_cast(pt,d,105)[3] for pt,d in zip(org.tolist(),rays.tolist())]
            blocked+=np.array([1/(1+d*.037) if d is not None else 0 for d in hits])
        ao=1-blocked.reshape(n.shape[:2])/count
        q,ln,lt,lv,_,_=low.islands[key]
        np.savez(OUT/(master.name+'-'+key+'.npz'),p=points,n=n,t=t,v=v,ao=ao,
            rect=rect,rot=rot,low=q,ln=ln,lt=lt,lv=lv,partial=key in master.partial)
        print('  sampled',key,points.shape[:2],flush=True)

def build(name,draw):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    low=Casting(name,'near')
    draw(low)
    near=low.object()
    export_glb(near,ART/(name+'.glb'))
    far=Casting(name,'far')
    draw(far)
    distant=far.object()
    export_glb(distant,OUT/(name+'-far.glb'))
    master=Casting(name,'master')
    draw(master)
    master.object()
    near.hide_render=distant.hide_render=True
    near.hide_set(True)
    distant.hide_set(True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(name+'.blend')),compress=True)
    sample(master,low)

