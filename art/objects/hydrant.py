"""NYC two-outlet street hydrant. Distances are millimetres.
See README.md for sources and the distinction between specified and inferred sizes.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from foundry import X,Y,Z,TAU,axis,unit,build,np,pi,sin,cos

LARGE=-.835
SMALL=LARGE+pi*.5
BORE=477
BOLT=1.555
RING=(1360,1060,246,126)
LINK=(1606,1060,218,110)
KEY=(1360,1186,240,110)
DROP=(1600,1225,224,71)
LUG=(0,1944,124,104)
STUD=(124,1944,205,104)
CRACK=(329,1944,1191,104)

def link(m,centre,along,across,a,b,wire,rect=LINK,key='links',roll=0):
    # Welded wire, straight sides and rounded ends. Holding loops are heavier.
    count=24 if m.high else 10
    steps=12 if m.high else 6
    along=unit(along)
    w=unit(np.cross(along,across))
    across=np.cross(w,along)
    u=(np.arange(count)+.5)[None,:]*TAU/count
    v=np.arange(steps+1)[:,None]*TAU/steps+roll
    d=np.cos(u)[...,None]*along+np.sin(u)[...,None]*across
    spine=centre+d*b+np.sign(np.cos(u))[...,None]*(a-b)*along
    p=spine+wire*(np.cos(v)[...,None]*d+np.sin(v)[...,None]*w)
    m.strip(key,p,rect,closed=True)

def keeper(m,theta):
    if m.far:return
    a=axis(theta)
    side=axis(theta+pi/2)
    # A retaining loop about the cap spigot, and a second anchorage in the
    # cast lug on the side of the barrel. The chain passes outside the skirt.
    origin=Z*BORE
    link(m,origin+235*a,Z,side,26,26,3.1,RING,'retainer')
    eye=origin+axis(theta-.52)*114-Z*32
    link(m,eye,axis(theta-.52),Z,13,9,3.5)
    # Fit the fall by arc length, avoiding the cap until below its bottom lip.
    knots=np.array([origin+236*a-34*Z,origin+240*a-106*Z,origin+221*a-171*Z,
        origin+194*a-190*Z,origin+155*a-171*Z-31*side,
        origin+135*a-111*Z-52*side,eye+6*a-Z*17])
    from mathutils import Vector
    from mathutils.geometry import interpolate_bezier
    curve=[]
    for i in range(len(knots)-1):
        p,q=knots[i:i+2]
        l=p+(q-knots[max(0,i-1)])/6
        r=q-(knots[min(len(knots)-1,i+2)]-p)/6
        curve.extend(interpolate_bezier(*map(Vector,[p,l,r,q]),24)[:-1])
    curve=np.array(curve+[Vector(knots[-1])])
    length=np.cumsum(np.r_[0,np.linalg.norm(np.diff(curve,axis=0),axis=-1)])
    qty=round(length[-1]/21.5)+1
    pitch=length[-1]/(qty-1)
    points=np.array([np.interp(np.linspace(0,length[-1],qty),length,a) for a in curve.T]).T
    for j,(c,d) in enumerate(zip(points,unit(np.gradient(points,axis=0)))):
        twist=j*pi*.5+.2*sin(2.1*j)+.35*j/qty
        right=unit(np.cross(d,side))
        link(m,c,d,right*cos(twist)+np.cross(d,right)*sin(twist),pitch*.5+2.1,7.8,2.18)

def draw(m):
    turn=m.lathe
    # The barrel runs down into the footpath through a tarred packing seam.
    def lip(h,r,a):
        ripple=1.6*np.sin(11*a)+.45*np.sin(7*a+.35)+1.1*np.cos(17*a)+1.4*np.cos(3*a+1.8)
        # Roadward is local -Y. Follow the actual 2% fall to the kerb, letting
        # the very thin outer lip disappear into the paving in broken arcs.
        radius=r+ripple*.72
        return h-.02*radius*np.cos(a)+.27*ripple+.31*np.sin(a*23+.73),radius
    turn('seam',[(-4,110),(-.6,108),(.12,105),(.85,102),(.63,98)],
         CRACK,56,shape=lip)
    turn('base',[(-30,101),(77,101),(84,102),(87,106),(88,113),(90,117),(93,119),
        (99,119),(101,117),(102,113),(104,113),(105,119),(107,122),(125,122),
        (128,120),(130,116),(132,109),(133,102),(133,97)],(0,958,1360,338),44)
    # Slightly tapered cast standpipe with 36 rounded narrow flutes.
    turn('barrel',[(127,104),(134,104),(138,102),(144,100),(161,100,1.9),
        (209,100,2.55),(345,102,2.75),(567,107,2.85),(589,107.4,2.5),
        (597,108),(600,110),(603,116),(608,125)],(0,0,1360,958),108,ribs=36,angle=-2.61)
    turn('flange',[(599,110),(604,119),(606,126),(611,134),(617,138),
        (621,140),(622,145),(624,150),(626,153),(630,154),(639,154),
        (642,152),(643,149),(644,142),(646,141),(647,149),(649,152),
        (652,153),(660,153),(663,151),(665,146),(665,132),(667,127),(671,123),
        (674,123),(676,120),(676,86)],(0,1296,2048,264),64)
    # Recesses give a spanner access to the two blue bonnet nuts.
    def pockets(h,r,a):
        d=np.abs((a-BOLT+pi/2)%pi-pi/2)
        width=np.maximum(.03,.235-.0038*(h-676))
        notch=np.clip((width-d)*28+.4,0,1)*np.clip((716-h)*.08,0,1)
        return h,r-notch*np.maximum(0,r-91)
    turn('bonnet',[(666,111),(673,120),(678,119),(680,117),(680,113),
        (683,113),(685,114),(688,114),(691,111),(693,110),(704,108,1.9),
        (718,104,2.1),(735,96.5,2.35),(750,86,3.2),(765,71,2.7),
        (771,63,1.65),(774,57,1.25),(781,53)],(0,1560,1520,384),108,ribs=36,shape=pockets)
    turn('crown',[(771,54),(773,58),(776,62),(780,62),(783,60),(784,54),
        (785,52),(787,53),(789,53),(792,50),(793,44),(794,43),(796,42),
        (798,39),(799,32),(799,30),(801,30),(803,33),(805,33),(806,30),
        (806,23),(802,20),(805,19)],(1520,1560,528,241),32)
    turn('stem',[(799,21),(806,21),(807,22),(815,22),(818,21),(818,17)],
         (1520,1801,310,72),28)
    turn('nut',[(811,20.6),(817,21.6),(820,21.6),(844,20.8),(847,20.3),
        (848,19.3),(848,15),(848,.2)],(1520,1873,305,175),20,angle=.38,polygon=5)
    # Captive bolts and their washers in the bonnet's two cut-outs.
    for theta in (BOLT,BOLT+pi):
        anchor=axis(theta)*114
        turn('washer',[(673,16),(677,16),(678,14),(678,10)],
             (1830,1801,218,72),18,anchor)
        turn('bolts',[(677,12),(678,14),(690,13.7),(691,12),(691,7),(692,6),(694,6),(694,.2)],
             (1825,1873,223,175),24,anchor,angle=theta+.15,polygon=6)
    # A cast breakaway coupling pulled shut by opposing lugs just above grade.
    if not m.far:
        for theta in (-1.35,pi-1.35):
            anchor=axis(theta)*120+Z*114
            t=axis(theta+pi/2)
            turn('joint',[(-19,10),(-17,14),(15,14),(17,12),(17,.2)],
                STUD,14,anchor,up=t,radial=Z)
            turn('lock',[(14,10),(19,11),(24,10),(25,.2)],(1606,1170,218,55),24,
                 anchor,up=t,radial=Z,angle=.27,polygon=6)

    def nozzle(key,angle,profile,rect,n=40,poly=0,ribs=0):
        turn(key,profile,rect,n,origin=Z*BORE,up=axis(angle),
             radial=axis(angle+pi/2),angle=-pi/2,ribs=ribs,polygon=poly,rotate=True)
    # The 4 1/2 inch pumper and the 2 1/2 inch hose outlet are not alike.
    nozzle('pumper',LARGE,[(52,95),(90,94),(104,90),(116,86),(129,82),(143,82),
        (149,80),(152,76),(152,70),(155,69),(158,69),(159,77),(161,81),
        (166,83),(171,83),(173,81),(175,79),(202,79),(205,78),(208,74),
        (210,62),(211,61),(215,61),(217,60),(219,55),(221,44),(225,32),
        (227,29),(231,29),(232,26),(232,22),(233,21),(242,21),(243,25),
        (245,26),(248,25),(249,19)],(1360,0,464,1060),44)
    nozzle('male',SMALL,[(68,68),(93,67),(104,64),(111,58),(125,52),(143,52),
        (147,50),(150,46),(150,42),(154,42),(155,44),(158,44)],
        (1824,0,224,674),31)
    nozzle('hose',SMALL,[(154,43),(155,49),(158,52),(163,52),(165,50),(167,49),
        (196,49),(199,48),(201,45),(202,32),(204,29),(207,23),(208,16)],
        (1824,674,224,622),30)
    for a,h in ((LARGE,246),(SMALL,205)):
        turn('keys',[(h,20),(h+3,21),(h+27,20.2),(h+29,19.5),(h+30,16),(h+30,.18)],
              KEY,20,origin=Z*BORE,up=axis(a),radial=axis(a+pi/2),angle=a-.05,polygon=5)
    if not m.far:
        # Raised rounded lugs on the pumper screw cap.
        for i in range(18):
            d=axis(LARGE)
            out=axis(LARGE+pi/2)*cos(TAU*i/18)+Z*sin(TAU*i/18)
            c=Z*BORE+out*74+d*189
            turn('lugs',[(-14,5),(-11,8.65),(11,8.65),(14,8),(15,6),(15,1)],
                  LUG,6,origin=c,up=d,radial=out)
        keeper(m,LARGE)
        # Several adhering and pendant beads, with uneven necks and bellies.
        for i,(a,r,s) in enumerate([(-.235,146,.84),(-.297,146,.46),(-.398,145,.34),
                    (-1.12,146,.82),(.243,147,.58),(.103,146,1.10),
                    (-2.2,151,1.18),(2.8,151,.73)]):
            c=axis(a)*r+Z*622.1 if i<6 else axis(LARGE)*(168+(i-6)*24)+Z*(BORE-82)
            stretch=[.31,.29,.18,.64,.32,1.09,.94,.48][i]
            fall=stretch*3.95
            tilt=unit(Z+axis(a+1.59)*(.075+.10*sin(i*4)))
            def bead(h,r,t):
                return h+.16*r*np.sin(t+i),r*(1.+.046*np.cos(2*t+i)+.03*np.cos(3*t-i))
            neck=s*(1.13+1.92*(1.-stretch))
            turn('drops',[(-fall-3.38*s,.07),(-fall-3.13*s,1.1*s),(-fall-2.52*s,1.92*s),
                 (-fall-1.66*s,2.36*s),(-fall-.68*s,2.44*s),(-fall+.18*s,2.08*s),
                 (-fall*.44,neck),(-.06,neck*1.36),(3.3,3.99*s)],
                 DROP,12,shape=bead,origin=c,up=tilt,radial=unit(np.cross(tilt,X)),angle=a)

if __name__=='__main__':build('hydrant',draw)
