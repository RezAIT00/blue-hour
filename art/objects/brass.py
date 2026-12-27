"""Brushed back plate, oxidised brass swivels and red caps."""
from project import np,paint,blur,mix,clamp,smooth
from enamel import paint_iron,col,tint

def finish(s):
    f=s.field
    key=s.key
    x,y,z=np.moveaxis(s.p,-1,0)
    if key=='wire':s.key='links'
    if key=='square':s.key='keys'
    color,orm,relief,wear=paint_iron(s)
    grit=f(2.4)
    dust=f(1)
    run=f(6,110)
    field=f(125)
    spot=f(19)
    patina=clamp(1.24*(1-s.ao)+.12*field+.08*run+.22*spot+.08*grit)
    high=smooth(.04,.9,s.convex)
    if key=='plate':
        # No emboss from other castings. A brushed finish has hairlines on one axis.
        brush=f(75,1.9)
        gloss=smooth(.86,1.7,brush+.26*spot)
        oval=np.hypot(abs(x)-100,z-483)
        seam=smooth(11,3,np.minimum(192-abs(x),166-abs(z-438)))
        bore=smooth(80,60,oval+.9*grit+2*spot)
        drip=smooth(493,423,z)*smooth(73,48,abs(abs(x)-100))*smooth(-1.8,2.4,run+.2*grit+spot)
        color=(col(181,182,173)+(14*field+6*brush+6*spot+4*run+2.5*dust)[...,None])
        color=tint(color,col(80,68,50),.71*clamp(patina+.57*bore+.65*drip))
        color=tint(color,col(50,45,38),seam*.92)
        relief=brush*.046+.078*gloss+.019*dust+.027*grit+.13*spot-.37*bore
        orm[:,:,0]*=1-.6*seam-.26*bore
        orm[:,:,1]=.345+brush*.041+.25*patina+.18*drip+.06*gloss
        orm[:,:,2]=.58-.37*patina-.24*drip-.16*seam
        # A small recessed cartouche with the building number, dies cut by hand.
        def stroke(x0,y0,x1,y1):
            dx=x1-x0
            dy=y1-y0
            t=clamp(((x-x0)*dx+(z-565-y0)*dy)/(dx*dx+dy*dy))
            return 1.93-np.hypot(x-x0-t*dx,z-565-y0-t*dy)
        dies=[(-21,7,-16,13),(-16,13,-7,13),(-7,13,-4,9),(-4,9,-4,4),
              (-4,4,-20,-11),(-20,-11,-20,-13),(-20,-13,-4,-13)]
        for h in (-13,0):
            dies.extend([(5,h+2,5,h+11),(5,h+11,8,h+13),(8,h+13,18,h+13),
                         (18,h+13,21,h+10),(21,h+10,21,h+3),(21,h+3,18,h),
                         (18,h,8,h),(8,h,5,h+2)])
        mark=smooth(-.68,.53,np.maximum.reduce([stroke(*d) for d in dies])+.19*grit)
        edge=np.minimum(37-abs(x),22-abs(z-565))
        rim=smooth(2.1,.6,abs(edge)+.13*grit)
        relief-=.98*blur(mark,.84)+.51*blur(rim,.61)
        color*=1-(mark*.38+rim*.23)[...,None]
        orm[:,:,1]+=.14*mark
        # Thin vertical deposit below the plug drain and old screw heads.
        for u,v in [(173,584),(173,292),(0,320)]:
            dx=abs(abs(x)-u+1.3*spot+2.4*field)
            streak=smooth(10,2,dx)*smooth(v+5,v-4,z)*smooth(v-115,v-12,z+.82*grit)
            color=tint(color,col(105,64,31),streak*.61)
            orm[:,:,1]+=.15*streak
    elif key in ('cover','square'):
        wear[...,0]=clamp(wear[...,0]+.3*smooth(1.45,2.4,grit+.27*dust+spot*.65))
        old=clamp(wear[...,0]*.93+.28*wear[...,1])
        red=col(166,29,25)+(9*spot+8*run+4*grit+2*dust+5*field)[...,None]
        red*=1-.38*patina[...,None]
        if key=='square':red*=.83
        color=tint(red,color,old)
        orm[:,:,1]-=.04
    elif key=='wire':
        # The chain is worn to a cleaner metal than the oxidised brass.
        color=tint(color,col(196,188,163),.78+.14*high)
        orm[:,:,0]=np.maximum(.88,orm[:,:,0])
        orm[:,:,1]=.19+.042*grit
        orm[:,:,2]=.61+.18*high
        relief*=.49
    else:
        grease=smooth(.19,.93,patina+.15*run+.19*spot)
        fresh=clamp(.23+.54*high+.11*grit+.14*field-.34*patina)
        brass=tint(col(143,105,63),col(219,181,116),fresh)
        oxide=tint(col(65,41,22),col(41,88,74),smooth(.28,1.45,spot+.42*grit+.28*field))
        color=tint(brass,oxide,grease)
        color+=(4*grit+7*field+9*spot+2*dust)[...,None]
        orm[:,:,1]=.37+.16*grease-.17*fresh+.048*grit
        orm[:,:,2]=.84-.54*grease
        relief*=.64
        if key=='swivel':
            knurl=smooth(.42,.71,np.sin(2*np.pi*88*s.u+9*s.v)*np.sin(2*np.pi*88*s.u-9*s.v))
            knurl*=smooth(77,80,-y)*smooth(96,93,-y)
            relief-=.42*blur(knurl,.7)
            color*=1-.19*knurl[...,None]
    return color,orm,relief,wear

paint('standpipe',finish,'plate boss bezel swivel cover square lug wire')
