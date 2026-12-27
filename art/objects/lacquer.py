"""Soot-black enamel and brass over the streetlight foundry bake."""
from project import np,paint,blur,mix,clamp,smooth
from enamel import paint_iron,col,tint

def lamp(s):
    key=s.key
    x,y,z=np.moveaxis(s.p,-1,0)
    # Avoid baked shadows travelling up the repeated courses.
    if key=='shaft':
        s.ao[:]=1.
    if key in ('ring','collar'):
        # The winding ironwork uses the same finish as the decorative bands.
        # Small profiles do not share actual bevel positions across the unwrap.
        s.normal[:]=[0,0,1]
        s.ao=.72+.28*s.ao
        s.convex*=.39
    color,orm,relief,wear=paint_iron(s)
    f=s.field
    flakes=f(3)
    dirt=f(13)
    grit=f(1.3)
    if key in ('escutcheon','latch','hinge'):
        rubbed=clamp(.58+.44*s.convex+.18*flakes+.22*dirt)
        color=tint(col(44,43,34),col(175,131,68),rubbed)
        orm[:,:,1]=.45-.21*rubbed+.035*grit
        orm[:,:,2]=.26+.69*rubbed
    else:
        color*=np.array([.79,.84,.84],dtype='f')
        orm[:,:,1]=clamp(orm[:,:,1]-.027)
        # Low grit and horizontal scuffing where tyres and delivery dollies hit.
        if key in ('plinth','waist'):
            scratch=smooth(1.1,1.85,f(33,1.7)+.21*grit+.17*flakes)
            scour=scratch*smooth(2.5,.6,abs(f(90)+.55*dirt))*smooth(530,140,z)
            color=tint(color,col(125,110,89),scour*.76)
            orm[:,:,1]=mix(orm[:,:,1],.24,scour)
            orm[:,:,2]=mix(orm[:,:,2],.58,scour)
            relief-=.13*scour
        if key=='door':
            # A weathered, hand-cut remnant of a permit on the hinged cover.
            q=y+.18*(z-765)+8
            d=z-768-.18*y
            edge=np.minimum(37-abs(q),22-abs(d))
            glue=smooth(-2,1,edge+.5*flakes)
            shreds=glue*smooth(-1.8,.4,edge+2*flakes)*smooth(-.18,.42,dirt+.4*flakes+.013*q)
            diagonal=smooth(1.,-.3,abs(q+d*.68)-4)
            color=tint(color,col(118,106,86),glue*.39)
            paper=tint(col(164,174,143),col(45,103,90),diagonal)
            color=tint(color,paper+(grit*10)[...,None],shreds)
            orm[:,:,1]+=.16*shreds
            relief+=.29*blur(shreds,.67)
    return color,orm,relief,wear

paint('crook',lamp,'plinth waist acanthus shaft door escutcheon hinge latch ring collar')
