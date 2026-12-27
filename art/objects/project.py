"""Project surfaces with corresponding UV strips. All data here is new.
Use with a local Python 3 + numpy and OpenCV. No photograph is ever read.
"""
from pathlib import Path
import cv2 as cv
import numpy as np

OUT=Path('out/S2')
cv.setNumThreads(2)

def clamp(x):
    return np.clip(x,0,1)

def smooth(a,b,x):
    t=clamp((x-a)/(b-a))
    return t*t*(3-2*t)

def mix(a,b,t):
    return a+(b-a)*t

def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-6)

def dot(a,b):
    return np.sum(a*b,axis=-1)

def blur(src,r):
    return cv.GaussianBlur(src,(0,0),r)

def write(file,values):
    cv.imwrite(str(file),np.clip(values[...,::-1]+.5,0,255).astype(np.uint8))

class Surface:
    def __init__(self,key,data):
        self.key=key
        self.rng=np.random.default_rng(sum((i+97)*ord(c) for i,c in enumerate(key)))
        self.rect=tuple(map(int,data['rect']))
        x,y,w,h=self.rect
        self.rot=bool(data['rot'])
        if self.rot:w,h=h,w
        self.w,self.h=w-12,h-12
        self.u,self.v=np.meshgrid((np.arange(self.w,dtype=np.float32)+.5)/self.w,
                                 (np.arange(self.h,dtype=np.float32)+.5)/self.h)
        def sample(k,d='v'):
            a=data[k].astype('f')
            v=data[d]
            yi=np.interp(self.v[:,0],v,np.arange(len(v))).astype('f')
            last=a.shape[1]-int(data.get('partial',False))
            return cv.remap(a,self.u*last,np.broadcast_to(yi[:,None],self.u.shape),
                            cv.INTER_LINEAR,borderMode=cv.BORDER_WRAP)
        self.p=sample('p')
        self.n=unit(sample('n'))
        self.ln=unit(sample('ln','lv'))
        t=sample('lt','lv')
        self.lt=unit(t-dot(t,self.ln)[...,None]*self.ln)
        self.lb=unit(np.cross(self.ln,self.lt))
        self.normal=np.stack([dot(self.n,a) for a in (self.lt,self.lb,self.ln)],axis=2)
        self.ao=clamp(blur(sample('ao'),1.65))
        # Signed curvature from changes of the master normals on either side of a pixel.
        # A raised casting edge and a deep crease should not wear at the same rate.
        self.convex=0.
        for dx,dy,tangent in [(0,6,self.lb),(6,0,self.lt)]:
            a,b=cv.remap(self.n,self.u*self.w+dx-.5,self.v*self.h+dy-.5,
                         cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE),cv.remap(
                         self.n,self.u*self.w-dx-.5,self.v*self.h-dy-.5,
                         cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
            self.convex=self.convex+dot(a-b,tangent)
        self.convex=blur(self.convex,1.1)

    def field(self,su,sv=None):
        """Band-limited noise, wraps around the object at the seam."""
        sv=sv if sv is not None else su
        nu,nv=max(3,round(self.w/su)),max(3,round(self.h/sv))
        tex=self.rng.standard_normal((nv,nu),dtype=np.float32)
        return cv.remap(tex,self.u*nu,self.v*nv,cv.INTER_CUBIC,borderMode=cv.BORDER_WRAP)

    def perturb(self,relief,gain=1):
        # Positive slopes move the normal towards -T,-B. The input rows run up.
        y,x=np.gradient(relief)
        self.normal[:,:,0]-=x*gain
        self.normal[:,:,1]-=y*gain
        self.normal=unit(self.normal)
        if self.rot:
            self.normal=self.normal[:,:,[1,0,2]]
            self.normal[:,:,1]*=-1
        return self.normal

    def add(self,dst,v):
        x,y,w,h=self.rect
        # Nonrotated islands have V upwards in the file. Rotated ones have +U down and +V right.
        src=v.transpose(1,0,2) if self.rot else v[::-1]
        dst[y:y+h,x:x+w]=np.clip(np.pad(src,((6,6),(6,6),(0,0)),mode='edge')+.5,0,255).astype(np.uint8)

def paint(name,fn,keys):
    atlas={suffix:np.full((2048,2048,3),value,np.uint8) for suffix,value in dict(
        c=(42,41,40),n=(128,128,255),orm=(255,105,0),wear=(0,0,0)).items()}
    used=np.zeros((2048,2048),dtype=bool)
    for key in keys.split():
        s=Surface(key,np.load(OUT/(name+'-'+key+'.npz')))
        x,y,w,h=s.rect
        rect=used[y:y+h,x:x+w]
        assert not np.any(rect), key
        rect[:]=True
        color,orm,relief,wear=fn(s)
        n=s.perturb(relief)
        for suffix,image in zip(atlas,[color,127.5*(n+1),255*orm,255*wear]):
            s.add(atlas[suffix],image)
        print(key, 'occlusion', s.ao.min().round(2), s.ao.mean().round(2),'normal',n[:,:,2].mean().round(2), flush=True)
    print(round(np.mean(used)*100,2),'% atlas incl. margins')
    for suffix,values in atlas.items():
        cv.imwrite(str(OUT/(name+'_'+suffix+'.png')),values[...,::-1])

