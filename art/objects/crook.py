"""Ornamental iron streetlight. LP-026_1 dimensions in mm. Glass is added by
the game at the light centre, so the opaque bake proxy never blocks the bulb.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from foundry import X,Y,Z,TAU,axis,unit,build,np,pi,sin,cos

SOLE=(0,0,832,792)
WAIST=(832,0,588,1560)
LEAF=(0,792,832,1020)
STEM=(1420,0,628,960)
DOOR=(1420,960,352,616)
BRASS=(1772,960,276,288)
HINGE=(1772,1248,276,328)
PIPE=(832,1576,448,472)
TRIM=(1280,1576,768,472)
GRIT=(0,1812,832,236)

def tube(m,points,r,n=10,squash=1.):
    path=np.asarray(points,float)
    t=unit(np.gradient(path,axis=0))
    a=np.arange(n)*TAU/n
    edge=np.cross(t,X)
    ring=X*np.cos(a)[None,:,None]*squash+edge[:,None,:]*np.sin(a)[None,:,None]
    m.strip(None,path[:,None,:]+ring*np.asarray(r).reshape(-1,1,1),PIPE)

def plaque(m):
    # Access door on the side, facing the approaching pedestrian. Plate arcs
    # in plan to fit the taper. Section oriented around the +X axis.
    ring=[]
    for u,v,a in [(1,-1,-pi/2),(1,1,0),(-1,1,pi/2),(-1,-1,pi)]:
        for b in np.linspace(a,a+pi/2,5):
            ring.append((u*(67.469-11)+11*cos(b),v*(114.3-11)+11*sin(b)))
    # Divide the long straight edges before bending the door around the shaft.
    outline=[]
    for p,q in zip(ring,ring[1:]+ring[:1]):
        segments=16 if m.high else 5
        count=segments if abs(p[0]-q[0])>60 else (3 if abs(p[1]-q[1])>60 else 1)
        outline.extend(np.linspace(p,q,count,endpoint=False))
    ring=np.stack(outline)
    sections=[]
    for d,scale in [(-12,1.098),(3,1.098),(5,1.08),(6,1.067),(6,1.025),(2,1.019),
                     (3,1.),(7,1.),(9,.994),(10,.979),(10,.941),(10,.7),(10,.4),(10,.01)]:
        y,z=np.array(ring).T*scale
        radius=168.-.056*z+d
        a=y/168.
        sections.append(np.stack([radius*np.cos(a),radius*np.sin(a),z+711],axis=-1))
    start=m.used
    points=np.stack(sections)
    m.strip(None,points,DOOR)
    # Unwrap in arc length and height. A polar strip UV would compress the
    # entire permit remnant into a point in the centre of the inspection door.
    if not m.high:
        p=points.reshape(-1,3)[m.f[-1].ravel()-start]
        arc=168.*np.arctan2(p[:,1],p[:,0])
        m.uv[-1]=np.stack([1596+arc*2.2,780+(p[:,2]-711)*2.3],axis=-1)/2048
    samples=126 if m.high else 24
    u,v=np.meshgrid(np.arange(samples)/samples,np.linspace(0,1,samples))
    a=(u-.5)*340/(2.2*168.)
    dz=(v-.5)*604/2.3
    R=178.-.056*dz
    p=np.stack([R*np.cos(a),R*np.sin(a),711+dz],axis=-1)
    tangent=np.stack([-np.sin(a),np.cos(a),np.zeros_like(v)],axis=-1)
    normal=unit(np.stack([np.cos(a),np.sin(a),np.full_like(v,.056)],axis=-1))
    m.islands['door']=(p,normal,tangent,v[:,0],DOOR,False)
    # Two 2-inch hinge pins, interleaved door and frame knuckles.
    for h in (645,777):
        m.lathe('hinge',[(0,.4),(0,7),(1,8),(15,8),(16,6),(17,8),(34,8),
                (35,6),(36,8),(50,8),(51,7),(51,.5)],HINGE,12,
                origin=(166.-.056*(h-686))*X-70*Y+(h-25)*Z)
    for y,z in [(52,711),(50,804),(50,617)]:
        a=y/168.
        d=X*cos(a)+Y*sin(a)
        origin=(174.-.056*(z-711))*d+Z*z
        r=12 if z==711 else 6
        m.lathe('escutcheon',[(0,r),(4,r),(5,r*.93),(5,r*.72),(6,r*.7),(6,1)],BRASS,16,
              origin=origin,up=d,radial=Z)
        m.lathe('latch',[(5,r*.56),(10,r*.56),(11,r*.51),(11,.4)],GRIT,
              origin=origin,up=d,radial=Z,polygon=6)

def base(m):
    m.lathe('plinth',[(-24,263),(170,263),(181,262),(185,259),(186,252),(190,251),
        (199,249),(207,244),(211,231),(217,223),(227,220),(229,216),(233,214),
        (240,214),(246,224),(256,235),(272,242),(287,239),(302,230),(307,216),
        (313,207),(318,201),(324,200)],SOLE,72,repeat=4,far_sides=12,angle=pi*.75)
    m.lathe('waist',[(322,200),(332,200),(340,197,1),(358,193,4),(404,183,6),
        (531,176,6),(812,161,6),(883,160,6),(926,162,5),(945,165,1),
        (953,171),(955,181),(957,185),(962,187),(968,184),(971,175),
        (977,174),(986,183),(1001,202),(1004,204)],WAIST,80,repeat=4,ribs=16,far_sides=12,angle=pi*.75)
    m.lathe('acanthus',[(1002,202),(1016,209,3),(1039,211,12),(1064,207,14),
        (1082,201,6),(1087,196),(1094,196),(1096,213),(1101,222),(1110,224),
        (1117,221),(1123,211),(1129,196),(1131,165),(1134,157),(1146,147),
        (1152,126),(1158,115),(1167,108),(1177,108),(1181,122),(1186,125),
        (1194,123),(1199,111),(1209,106),(1221,109),(1244,115,5),(1276,117,9),
        (1333,108,8),(1374,101,4),(1388,98),(1393,109),(1398,112),
        (1404,110),(1411,97),(1422,95),(1427,85)],LEAF,80,repeat=4,ribs=16,angle=pi*.75,far_sides=12)
    if not m.far:plaque(m)

def shaft(m):
    # Plain courses repeat up the shaft beneath the three ferrules.
    def course(z,top,r,real=False):
        n=max(1,round((top-z)/470))
        if m.far:n=1
        for i in range(n):
            h=z+(top-z)*i/n
            m.lathe('shaft' if real and i==0 else None,[(h,r),(z+(top-z)*(i+1)/n,r)],STEM,20,far_sides=8)
    course(1419,3680,80,True)
    course(3640,5640,65)
    course(5620,6110,57.15)
    course(6060,7020,45)
    m.lathe('collar',[(3599,79),(3601,92),(3607,97),(3622,96),(3632,88),(3636,85),
      (3670,85),(3674,94),(3682,99),(3692,95),(3698,84),(3732,82),(3745,85),
      (3757,95),(3766,96),(3772,87),(3780,77),(3846,75),(3851,83),(3863,85),(3868,76),
      (3872,64)],TRIM,32,far_sides=8)
    m.lathe('ring',[(5537,64),(5542,82),(5552,89),(5567,89),(5577,71),(5588,68),
        (5669,68),(5675,72),(5685,82),(5696,75),(5701,57)],PIPE,24,far_sides=8)
    m.lathe(None,[(5698,61),(5722,74),(5782,94),(5812,106),(5837,127),(5843,142),
        (5854,145),(5876,145),(5885,128),(5892,97),(5919,80),(5942,70),
        (6045,66),(6051,76),(6063,74),(6070,66),(6091,62),(6101,68),(6109,68),
        (6114,45)],TRIM,32,far_sides=10)
    m.lathe(None,[(6673,44),(6682,62),(6780,70),(6798,74),(6809,82),(6822,81),
        (6827,65),(6855,60),(6903,47),(6908,57),(6925,57),(6930,44),(6960,44),
        (6968,54),(6982,54),(6989,43),(7025,43),(7031,35)],PIPE,24,far_sides=8)

def arm(m):
    # A 29 inch return from shaft to optical axis, 2 7/8 inch OD.
    a=np.linspace(0,pi,11 if m.far else 35)
    path=[Z*7012]+[Z*(7470+368.3*sin(t))-Y*368.3*(1-cos(t)) for t in a]+[Z*6927-Y*736.6]
    tube(m,path,36.5125,6 if m.far else 12)
    m.lathe(None,[(7860,35),(7879,39),(7883,43),(7894,41),(7899,30),
        (7929,30),(7934,33),(7942,29),(7943.85,1)],PIPE,16,origin=-Y*368.3)
    # Inward double scroll, lentil-shaped bosses in the plane of the arch.
    def curl(points,centre,r0,r1,start,turns,rad):
        a=np.linspace(0,1,14 if m.far else 53)
        pts=points+[(centre[0]+cos(start+v*TAU*turns)*r,centre[1]+sin(start+v*TAU*turns)*r)
                    for v,r in zip(a,np.linspace(r0,r1,len(a)))]
        tube(m,[-Y*y+Z*z for y,z in pts],rad,4 if m.far else 8,1.22)
        return -Y*pts[-1][0]+Z*pts[-1][1]
    a=curl([(362,7825),(451,7770)],(389,7510),252,28,1.04,-1.51,18)
    b=curl([(26,6984),(62,7090),(111,7160)],(159,7104),99,18,.74,-.97,14)
    tube(m,[-Y*y+Z*z for y,z in [(145,7164),(185,7193),(235,7269),(247,7310),(262,7361),(281,7380)]],
         19,4 if m.far else 8)
    if not m.far:
        for centre,r in [(a,50),(b,31),(Z*7631-Y*377,29),(Z*7752-Y*424,22)]:
            m.lathe(None,[(-1.24*r,.3),(-1.16*r,.54*r),(-.66*r,r),(.66*r,r),(1.16*r,.54*r),(1.24*r,.3)],
                    PIPE,12,origin=centre,up=X,radial=Z)
    # Pendant, retaining ring and drip edge.
    m.lathe(None,[(6671,1),(6671,154),(6666,161),(6666,177),(6673,185),(6692,186),
        (6701,182),(6704,193),(6712,196),(6727,191),(6735,179),(6739,159),
        (6751,143),(6767,131),(6799,122),(6868,113),(6917,111),
        (6922,114),(6934,112),(6944,103),(6959,88),(6967,57),(6980,50),
        (6989,59),(6998,58),(7005,48),(7048,46),(7053,50),(7063,46),(7068,36)],
        TRIM,32,origin=-Y*736.6,far_sides=9)

def draw(m):
    m.tolerance=9.5
    base(m)
    shaft(m)
    arm(m)

if __name__=='__main__':build('crook',draw)
