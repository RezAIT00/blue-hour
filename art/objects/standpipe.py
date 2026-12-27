"""Twin inlet in the steel base of the loading platform. All lengths in mm."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from foundry import X,Y,Z,TAU,axis,unit,build,np,pi,sin,cos
from hydrant import link

D=-Y
PLATE=(0,0,1560,1352)
BEZEL=(0,1352,1504,422)
PLUG=(0,1774,1504,274)
COLLAR=(1560,0,488,1340)
NUT=(1560,1340,488,315)
HEX=(1504,1655,544,220)
PIN=(1504,1875,272,173)
WIRE=(1776,1875,272,173)
CENTRE=Z*438

def plate(m):
    # Rolled sheet and compressed rubber edging. Orthographic UVs here, so
    # each mm of the brushed face covers the same number of texels.
    ring=[]
    for u,v,a in [(1,-1,-pi/2),(1,1,0),(-1,1,pi/2),(-1,-1,pi)]:
        for b in np.linspace(a,a+pi/2,3 if m.far else 7):
            ring.append((u*(192-7)+7*cos(b),v*(166-7)+7*sin(b)))
    path=[(-12,0),(2,0),(3,1.25),(3,2.5),(4,3.5),(5,2),(8,2),
          (9.8,2.7),(10.3,3.5),(10.4,4.9),(10.4,29),(10.4,115),(10.4,165.96)]
    if m.far:path=[(-9,0),(8,0),(10.4,4),(10.4,165.96)]
    sections=[]
    for h,r in path:
        x,z=np.array(ring).T
        x=x*(1-r/166)
        z=z*(1-r/166)
        sections.append(np.stack([x,np.full_like(x,-h),z+438],axis=-1))
    p=np.stack(sections)
    start=m.used
    m.strip(None,p,PLATE)
    if not m.high:
        pts=p.reshape(-1,3)[m.f[-1].ravel()-start]
        uv=np.stack([(pts[:,0]+192)*4+12,2048-676+(pts[:,2]-438)*4],axis=-1)/2048
        m.uv[-1]=uv
    if not m.far:
        n=176 if m.high else 12
        u,v=np.meshgrid(np.arange(n)/n,np.linspace(0,1,n))
        p=np.stack([387*(u-.5),np.full_like(v,-10.4),438+335*(v-.5)],axis=-1)
        m.islands['plate']=(p,np.broadcast_to(D,p.shape),np.broadcast_to(X,p.shape),v[:,0],PLATE,False)

def cast(m):
    for s in [-1,1]:
        o=CENTRE+X*(s*100)+Z*45
        def tap(k,profile,rect,n,**kw):
            m.lathe(k,profile,rect,n,origin=o,up=D,radial=X,**kw)
        # Fixed octagonal wall nut and raised retaining ring around the swivel.
        tap('boss',[(6,65),(11,67),(15.5,67),(18,65),(24,65),(26,62),(26,48)],NUT,32,polygon=8)
        tap('bezel',[(22,52),(25,53),(27,54),(30,53),(33,52),(38,52),(39,54),
            (43,55),(45,54),(46,51),(48,51),(49,53),(52,55),(64,55),(68,54),
            (70,51),(73,50),(74,47),(74,41),(70,39),(65,39)],BEZEL,60,far_sides=12)
        tap('swivel',[(63,47),(67,47),(70,50),(73,53),(76,54),(97,54),
            (99,53),(100,51),(100,42),(97,40),(91,40)],COLLAR,56,rotate=True,far_sides=12)
        # Caps have raised rims, a turned face, and a bevel round the wrench boss.
        tap('cover',[(93,43),(100,45),(101,50),(103,51),(107,51),(109,50),
            (111,48),(112,44),(112,40),(110,38),(109,36),(109,22),(111,19),
            (115,18),(116,16),(116,1)],PLUG,64,far_sides=14,angle=-pi+s*.867)
        tap('square',[(114,14.5),(116,14.5),(131,14.5),(133,13.8),(134,12.1),(134,.5)],
            HEX,20,polygon=4,angle=.71+s*.28)
        for i in range(4):
            a=i*pi/2+.6*s+s*.12
            r=cos(a)*X+sin(a)*Z
            m.lathe('lug',[(48,7.5),(51,8.9),(54,8.9),(55,7.5),(67,7.5),(69,6.1),(69,.3)],
                    PIN,12,origin=o+85*D,up=r,radial=D,far_sides=5)
        if m.far:continue
        # Short length of the retaining chain. Different falls on the two plugs.
        corner=o+98*D-30*Z-s*41*X
        link(m,corner,D,Z,9,6,1.65,WIRE,'wire')
        end=o+32*D-s*55*X-28*Z
        pts=[]
        for t in np.linspace(0.,1.,151):
            p=corner*(1-t)+end*t
            p-=4*t*(1-t)*(Z*(81-13*s)+X*(24*s)+D*8)
            pts.append(p)
        p=np.stack(pts)
        # Follow arc length, so the end links don't stretch across the curve.
        d=np.cumsum(np.r_[0,np.linalg.norm(np.diff(p,axis=0),axis=1)])
        for j,t in enumerate(np.linspace(5,d[-1]-3,round(d[-1]/11.15))):
            k=int(np.searchsorted(d,t))
            v=unit(p[min(k+1,len(p)-1)]-p[k-1])
            w=unit(np.cross(v,X))
            a=j*pi*.5+.49*t/d[-1]
            link(m,p[k],v,cos(a)*w+sin(a)*np.cross(w,v),7.58,4.61,1.42,WIRE,'wire')
    if not m.far:
        for x,z in [(-173,146),(173,146),(-173,-146),(173,-146),(0,-118)]:
            o=CENTRE+x*X+z*Z
            m.lathe(None,[(6,8),(10,8),(11,9),(12,9),(13,8),(13,6),(17,6),(18,4),(18,.2)],
                    PIN,14,origin=o,up=D,radial=X)

def draw(m):
    m.tolerance=3.9
    plate(m)
    cast(m)

if __name__=='__main__':build('standpipe',draw)
