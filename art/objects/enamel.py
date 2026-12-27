"""Enamel, aluminium paint, bare iron, rust, trapped dirt, rain and old lettering."""
from project import np,cv,paint,blur,mix,clamp,smooth
from math import pi

def col(*rgb):return np.array(rgb,dtype='f')
def tint(a,b,t):return mix(a,b,t[...,None])

def relief_numbers(x,y):
    """Our own 12 water main stencil. Dimensions in mm."""
    def bar(ax,ay,bx,by,radius):
        dx,dy=bx-ax,by-ay
        t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy))
        return radius-np.hypot(x-ax-t*dx,y-ay-t*dy)
    one=np.maximum.reduce([bar(-50,39,-32,53,8),bar(-32,52,-32,-50,10),bar(-49,-51,-16,-51,8)])
    two=np.maximum.reduce([bar(6,36,17,50,9),bar(17,50,41,50,9),bar(41,50,50,38,9),
        bar(50,38,50,18,9),bar(50,18,7,-33,9),bar(7,-33,7,-51,9),bar(7,-51,49,-51,9)])
    return np.maximum(one,two)

def paint_iron(s):
    f=s.field
    key=s.key
    u,v=s.u,s.v
    x,y,z=np.moveaxis(s.p,-1,0)
    theta=np.arctan2(x,-y)
    r=np.hypot(x,y)
    sun=s.n[:,:,2]
    # Pits in the casting persist through layers of uneven, rounded enamel.
    zone=f(87)
    cloud=f(30)
    runs=f(4,68)
    flake=f(11)
    grit=f(3.5)
    sand=f(1.65)
    dust=f(1)
    pits=smooth(1.6,2.6,-grit*.48-sand*.63+.27*flake)
    grind=.41*zone+.46*cloud+.46*flake+.4*grit+.27*sand+.16*dust
    roughen=blur(grit*.46+sand*.25+dust*.14,.62)+.38*flake
    ao=s.ao.copy()
    patina=clamp((1-ao)*1.5+smooth(.18,-1.,s.convex)*.39)
    edge=smooth(.04,1.08,s.convex)
    # Chips start round wrench flats and bolt shoulders. More metal is burnished
    # on the inner curves of the wire, and at the contact track on the spigot.
    heavy=key in ('nut','keys','stem','lock','joint','bolts','lugs')
    chain=key in ('links','retainer')
    chrome=key in ('bonnet','crown','washer')
    drive=x*np.sin(-.835)-y*np.cos(-.835)
    rubbed=np.zeros_like(z)
    if key=='pumper':
        rubbed=smooth(7,1,abs(drive-236.5))*.9
    if key=='barrel':
        # Where the hanging chain knocks the barrel below its side anchor.
        rubbed=smooth(15,1,abs(theta+1.34+.075*np.sin(z*.018))*102)*smooth(126,38,abs(z-405))
    if key in ('nut','keys'):
        rubbed=smooth(.85,.97,v)*.9+.62*smooth(.45,.91,edge)
    below=smooth(187,40,z)
    salt=below*clamp(.87+.3*cloud)+smooth(45,2,z+6*grit)
    silver=smooth(642,649,z+1.35*runs+.47*grit-.55*flake) if key=='flange' else np.full_like(z,float(chrome))
    # Brush overlap and the dark line of the joint beneath the dome.
    if key=='flange':
        silver=np.maximum(silver,smooth(640,645,z+6*smooth(.75,2,runs+grit*.25+flake*.37))*.9)
    scaling=1.24 if heavy else 1.0
    failed=(.54*grind+.18*runs+.45*patina+.36*silver+.67*salt+(.79*scaling)*edge
            +.97*rubbed+.18*heavy+.33*chain)
    if key=='barrel':
        failed+=.37*smooth(.8,1.6,cloud)*smooth(350,125,z)
    peel=smooth(1.22,1.48,failed)
    bare=smooth(1.49,1.69,failed)
    stain=smooth(.98,1.67,failed+.24*cloud+.18*grit)
    rust=clamp((.12+stain*.72+.59*salt+.29*patina+.18*flake-.77*rubbed-.3*edge)*bare)
    steel=bare-rust
    if chain:
        steel=clamp(.75+edge*.25+.11*runs+.16*grind-.22*patina)
        peel=bare=clamp(.87+.24*cloud+.22*grit)
        rust=clamp(bare-steel)
    if key=='nut' or key=='keys':
        # Planar wrench scuffs, grooves in the hammered top.
        scrape=smooth(1.22,2.0,f(31,1.8)+grit*.27)*smooth(0,.42,v)
        steel=clamp(steel+.68*scrape+.64*smooth(.7,.88,v))
        rust*=1-steel
    coat=tint(col(53,55,55),col(209,208,202),silver)
    if key=='bolts':coat[:]=[17,97,165]
    if key=='stem':coat[:]=[111,100,81]
    coat+=(4*zone+3.1*cloud+2.3*grit+1.2*sand+1.1*dust+2.4*runs)[...,None]
    coat*=1-(.19*patina+.12*stain+.16*salt)[...,None]
    # An older coat of oxide primer shows through in an irregular thin lip.
    primer=tint(col(103,46,29),col(62,56,44),clamp(.52*silver+.58*patina+.29*flake))
    color=tint(coat,primer,peel)
    brown=tint(col(50,32,25),col(160,85,39),clamp(.4+grind*.37+grit*.23))
    color=tint(color,brown,rust)
    bright=tint(col(96,94,87),col(184,179,166),clamp(edge*.34+sand*.17+.35*rubbed+.28+.21*grit))
    color=tint(color,bright,steel)
    dirt=clamp((patina*.59+.48*below+.16*cloud+.13*sand-.23)*(.8+stain))
    color=tint(color,col(84,69,48),dirt*.8)
    relief=(roughen*.123+blur(dust,.64)*.022+.033*grit+.064*runs+.28*cloud-.35*pits
            -.37*blur(peel,.78)-.26*blur(bare,.69)+.14*rust*grit)
    metal=clamp(silver*.105*(1-peel)+.79*steel)
    # Darken sheltered areas but do not bake highlights. ORM occlusion includes
    # small cavities that did not warrant a triangle.
    ao=clamp(ao**1.13*(1-.34*pits-.2*patina))
    wet=clamp(.74+.18*sun-.66*patina+.25*runs+.1*zone-.42*dirt)
    rough=clamp(.505+.22*rust+.25*dirt+.036*grit+.057*flake-.164*wet-.129*steel+.065*silver)
    if chain:
        color=tint(color,col(170,156,131),.36*steel)
        ao=np.maximum(.55,ao)
        rough=clamp(.245+.045*grit+.11*rust)
    if key=='pumper':
        # An end face loses arc length as the profile reaches the spigot.
        # Limit the slope across that narrowing arc.
        relief=mix(relief,blur(relief,1.9),.79*smooth(200,230,drive))
    if key=='barrel':
        # Raised casting seam down the sides, with older foundry numbers in relief.
        seam=smooth(2.1,.22,np.abs(np.cos(theta)*101+.22*grit))
        relief+=.58*seam
        # Numbering centred on the road face. Thin overpaint on the fluting,
        # flecks of an older stencil showing just beneath.
        xx=theta*102+2.8+.015*(z-278)+.6*grit
        yy=z-279+.035*xx+.42*sand
        glyph=relief_numbers(xx,yy)
        ink=smooth(-1.2,1.4,glyph+1.4*grit+.76*sand+.41*flake)
        ink*=clamp(1-peel*.88-.24*patina-smooth(.7,1.55,grind+.17*runs)*.92)
        faded=smooth(-6,3,glyph+2.5*grit)*smooth(.46,1.75,grind)
        color=tint(color,col(120,115,95),faded*.46)
        color=tint(color,col(185,182,157)+(sand*8+dust*5)[...,None],ink*.91)
        relief+=.18*blur(ink,.68)
        rough+=.08*ink
        # Rain-softened glue and torn stock of a removed paper notice on back.
        dx=np.arctan2(-x,y)*103
        dy=z-369+.083*dx
        frame=np.minimum(64-np.abs(dx),37-np.abs(dy))
        glue=smooth(-2,.8,frame+grit+2*flake)
        stub=glue*smooth(-1.8,.9,frame+grit+2*flake)*smooth(.18,.45,grind+dx*.009-.009*dy)
        color=tint(color,col(90,84,71),.45*glue)
        color=tint(color,col(160,148,123)+(grit*12+zone*11)[...,None],stub)
        relief+=.48*blur(stub,.63)
        rough+=.21*stub+.09*glue
        relief+=.18*blur(smooth(.58,.98,runs)*smooth(-.4,.64,zone),1.8)
    if chrome or key=='flange':
        # A broken film hangs on the rolled white lip. The chipped spots and
        # the underside of the joint remain dull and reddish.
        ridges=clamp(.53*edge+.49*np.maximum(0,sun)+.34*silver)
        film=clamp(smooth(.18,.63,ridges+.18*runs+.16*cloud+.12*grit)*(1-.81*peel)*(1-.6*dirt))
        rough=mix(rough,.097+.033*grit,film)
        relief*=1.-.39*film
        metal+=.18*film*silver
        color+=((6+3*grit)*film*silver)[...,None]
    if key in ('seam','drops'):
        if key=='seam':
            # Tar and aggregate, almost flush. Open the ground-plane occlusion
            # here because the plane used to bake the high mesh has no slope.
            sandstone=smooth(.33,1.6,grit+.3*cloud+.22*dust)
            color=tint(col(54,49,46),col(123,110,99),sandstone)
            color+=(grind*8+dust*5+grit*6)[...,None]
            rough=.36+.062*grit+.15*sandstone
            relief+=.42*blur(sandstone,.56)
            ao=.77+.14*sandstone
            metal[:]=0
        else:
            color[:]=[136,157,169]
            rough[:]=.064
            metal[:]=.89
            relief*=.018
            ao=np.maximum(ao,.8)
    else:
        # Tiny beads and a few long water tracks on outward-facing enamel.
        # The big hanging drops are meshes. Relief and roughness share a mask.
        beads=np.zeros_like(ao)
        for _ in range(int(ao.size/520)):
            rad=s.rng.choice([1.3,1.6,2.3,2.8,3.6,4.6,5.8],p=[.17,.23,.24,.18,.12,.05,.01])
            tall=rad*s.rng.uniform(.9,1.75)
            cx,cy=s.rng.integers(s.w),s.rng.integers(s.h)
            x0,x1=max(0,cx-7),min(s.w,cx+8)
            y0,y1=max(0,cy-10),min(s.h,cy+11)
            a,b=np.ogrid[y0:y1,x0:x1]
            d=1-((a-cy)/tall)**2-((b-cx)/rad)**2
            spot=np.sqrt(clamp(d))*.59*rad*clamp(wet[cy,cx]+.13)
            beads[y0:y1,x0:x1]=np.maximum(beads[y0:y1,x0:x1],spot)
        water=smooth(.06,.69,beads)
        relief+=blur(beads,.47)
        rough=mix(rough,.078,water)
        color*=1-.125*water[...,None]
    return np.clip(color,11,224),np.stack((ao,np.clip(rough,.062,.87),metal),axis=-1),relief,np.stack((peel,steel,rust),axis=-1)

if __name__=='__main__':
    paint('hydrant',paint_iron,'seam base barrel flange bonnet crown stem nut washer bolts joint lock pumper male hose keys lugs retainer links drops')
