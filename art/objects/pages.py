"""Shared wear and finish pages. RGB multiplies the vertex dye in linear light.
One page uses 0.24 m of grain. Slope maps are OpenGL, +Y points up the sheet.
Run with the same local Python as bake.py. No photos, fonts or scanned masks.
"""
import cv2 as cv
import numpy as np
from pathlib import Path
from chalk import extra, finish_prints
cv.setNumThreads(2)
rng=np.random.default_rng(4031)
out=Path('out/S2')
N=512
y,x=np.mgrid[:N,:N].astype('f')
u,v=x/N,y/N
maps=[np.empty((4*N,4*N,3),np.uint8) for _ in range(3)]
def field(width=1,height=None):
    return cv.resize(rng.standard_normal((max(1,round(N/(height or width))),max(1,round(N/width)))).astype('f'),(N,N),interpolation=cv.INTER_CUBIC)
def clip(x): return np.clip(x,0,1)
def stroke(count,lmin,lmax,fat,dy=1):
    line=x*0
    for i in range(count):
        a,b=rng.integers(N,size=2)
        c,s=rng.uniform(lmin,lmax),rng.uniform(-dy,dy)
        cv.line(line,(a,b),(int(a+c),int(b+c*s)),float(rng.uniform(.15,1)),int(rng.integers(1,fat+1)),cv.LINE_AA)
    return cv.GaussianBlur(line,(3,3),.53)
def rgba(gray,tint):
    return np.broadcast_to(gray,(N,N))[...,None]*np.array(tint)
def finish(i,h,value,roughness,metal=0,occlusion=1,tint=(1,1,1)):
    co=rgba(value,tint) if np.ndim(value)<3 else value
    dv,du=np.gradient(h)
    direction=np.stack((-du,dv,1+x*0),axis=-1)
    normal=direction/np.linalg.norm(direction,axis=-1,keepdims=True)
    orm=np.stack(np.broadcast_arrays(x*0+occlusion,roughness,metal),axis=-1)
    a,b=divmod(i,4)
    for target,src in zip(maps,(co,.5*normal+.5,orm)):
        target[a*N:(a+1)*N,b*N:(b+1)*N,:]=np.uint8(clip(src)*255+.5)
grain=field()
dirt=clip((field(35)+.42*field(7)+.17*field()-1.0)*1.68)
patina=clip(field(48)+.74*field(9)+.27*field(2)-.8)
# Rolled stainless, wipe trails and fine hairline scratches.
scratch=stroke(255,2,65,2,.34)+.47*stroke(115,6,88,1,4)
brushed=.7*field(17,1)+.28*field(50,2)+.24*grain
finger=clip(.43*field(43)+.4*field(29)+.18*field(4)+.51)
# Prints in roughness only. A few elliptical ridges peter out on a swipe.
for sx,sy,a,b in ((151,171,15,27),(198,168,18,24),(236,149,14,23),(442,388,14,28)):
    px,py=(x-sx)/a,(y-sy)/b
    rr=np.sqrt((px+.27*py)**2+(py-.05*px**2)**2)
    finger+=clip(1-rr**2)*(.8+.61*np.cos(31*rr))
run=clip(.36*np.roll(field(90),125,axis=1)+.33*brushed.T+.15*grain-.19)
finish(0,.039*brushed-.073*scratch+.011*run,.978+.015*brushed-.041*run-.032*scratch,
       .347+.039*finger+.023*brushed+.052*scratch-.034*run,.94-.057*run)
# Galvanised stampings. Dull inclusions at the bottom of the bath.
flakes=np.zeros((N,N),'f')
for i in range(3600):
    a,b=rng.integers(N,size=2)
    cv.fillConvexPoly(flakes,((rng.normal(0,6,(3,2))+[a,b])).astype('i'),float(rng.normal()))
spangle=.56*flakes+.31*field(8)+.31*grain
finish(1,.016*spangle-.072*scratch+.03*brushed,.959+.026*spangle-.056*run,
       .373+.017*spangle+.086*scratch+.023*brushed,.914-.075*run)
# Rubber and oxidised paint.
checks=clip(1-abs(field(15)+.026*grain)*20)*clip(.25+field(41))
finish(2,.14*field(2)+.068*grain-.38*checks,.88+.086*grain-.19*checks-.16*dirt,.61+.12*patina)
flakes=clip(2.4*(.9*field(8)+.73*field(3)+.46*field()+field(38)-2.69)+.38)
chip=cv.GaussianBlur(flakes,(5,5),.85)
rain=clip(.42*field(6,97)+.5*field(2,76)+field(81)-.58)
finish(3,.028*grain-.34*chip-.17*scratch+field(4)*.088,.978-.17*chip-.057*rain-.18*scratch,
       .36+.15*chip+.19*rain+.042*field(8),.09+.55*flakes,1-.14*chip)
# A film of water bridges the pits on the vaulted roof of the letter box.
# Keep the hand traces and chips. The long lights reflect in the clear area.
pool=maps[2][354:N,3*N:4*N]
pool[:,:,1]=np.uint8(clip(.134+.04*finger[354:]+.083*chip[354:]+.017*run[354:])*255)
surface=maps[1][354:N,3*N:4*N]
surface[:,:,:2]=np.uint8((surface[:,:,:2].astype('f')-128)*.29+128)
# Crinkles in thin polyethylene. Fine pinches run in the pull direction.
a=field(21,101)+.29*field(6,66)+.093*field(2,29)
crease=np.exp(-2.5*abs(a))
finish(4,crease*1.3+field(7,76)*1.4+.066*grain,.91-.19*crease+.04*grain,.225+.07*field(12)+.06*patina)
# Sawn planks with rifts and knots.
t=y+85*np.exp(-((x-150)**2*.37+(y-229)**2)/2930)+4*field(126,35)+field(31,12)
rays=np.sin(t*.67+.56*np.sin(.2*t)+.76*field(140,9))
heart=np.exp(-((x-145)**2*.43+(y-221)**2)/553)
sap=field(143,3)*.08+field(42,1)*.044+rays*.077
finish(5,sap*1.42+.19*field(19,1)+.04*grain,.86+sap-.3*heart-.24*patina,.62+.15*field(39))
# Corrugated kraft, tide line from wicking and pressed fibre.
edge=22*field(57)+7*field(9)+3*field(2)
wick=clip((y-391+edge)/14)
tide=np.exp(-abs(y-390+edge)/8)
flute=np.sin(1.03*x+.5*field(58))
finish(6,.054*grain+.12*field(2)+.36*flute+.3*field(9),.93+.027*flute+.055*grain-.27*wick-.21*tide-.13*patina,
       .77-.39*wick+.056*grain,0,1-.14*wick)
# Hemp. The crosswind spirals belong to the rope, so U follows its length.
strand=1-abs(np.sin((x-1.24*y)*.32))
finish(7,strand*.61+field(2)*.18,.87-.21*strand+.077*grain,.73)
weave=(np.sin(np.pi*2*x/4)*np.cos(np.pi*2*y/3.6))
finish(8,.062*weave+.031*field()+field(47)*.68,.933+.028*grain+.031*weave-.116*rain,.71+.038*field(8))
# Touched brass: a polished centre and dull deposits at the margins.
tarnish=clip((u-.5)**2*2.72+patina*.65+.33*dirt+scratch*.22)
finish(9,.021*brushed-.26*scratch+.093*chip,rgba(.998+.025*grain,(1,1,1))-rgba(tarnish,(.35,.26,.16)),
       .18+.28*tarnish+.059*brushed+.18*scratch,.98-.27*patina)
# Bark, orange rind, leaves and printed labels.
fissure=clip(abs(field(14,69)+.68*field(5,32)+.08*field(2))-1.22)
finish(10,field(4,22)*1.35+field(3)*.45-3*fissure,.77-.51*fissure+.125*field(16)+.065*grain,.8,0,1-.47*fissure)
pore=clip((field(1.9)+.38*grain-1)*1.35)
finish(11,.24*field(3)-.52*pore,.956-.14*pore+.029*grain,.367+.057*grain+.078*pore)
leaf=np.exp(-18*abs(np.sin(.32*x-.26*abs(y-256)+field(57)*.17)))
# A few highlights survive on the ridges of the rain-darkened leaf.
finish(12,leaf*.29+.079*grain,.906+.069*leaf+.041*grain-.178*patina,.55+.16*patina-.083*leaf)
finish(13,.034*field(4,16)+.012*grain+.11*crease,.973+.012*grain-.033*rain,.29+.045*field(34))
# Gravel around settled feet.
finish(14,.48*field(2)+.49*field(4)+1.1*field(11),.729+.184*field(5)+.115*field()+.116*field(16),.72,0,.93-.2*patina)
# Shop's board. Our own strokes, chalked coffee bowl, price, arrow. x and y
# are drawn from the top left, 512 pixels square before stretching on its frame.
mask=np.zeros((N,N,3),np.uint8)
chalk=(248,240,207)
ochre=(249,174,74)
def mark(points,w=5,colour=chalk):
    cv.polylines(mask,[np.array(points,'i')],False,colour,w,cv.LINE_AA)
def ellipse(p,r,a=0,b=360,w=4,colour=chalk):
    cv.ellipse(mask,p,r,0,a,b,colour,w,cv.LINE_AA)
def letter(word,x0,y0,dx,dy,width,colour):
    pen={
      'C':[[8,1,6,0,2,0,0,2,0,8,2,10,6,10,8,9]],
      'O':[[6,0,2,0,0,2,0,8,2,10,6,10,8,8,8,2,6,0]],
      'F':[[0,10,0,0,8,0],[0,5,6,5]],'E':[[8,0,0,0,0,10,8,10],[0,5,6,5]],
      '2':[[0,2,2,0,6,0,8,2,8,4,0,10,8,10]],'5':[[8,0,0,0,0,4,6,4,8,6,8,8,6,10,2,10,0,9]],
      '0':[[4,0,1,1,0,5,1,9,4,10,7,9,8,5,7,1,4,0]]}
    pen.update(extra)
    for i,ch in enumerate(word):
        for line in pen[ch]:
            mark([(x0+i*dx+(a+.083*(10-b))*dx/10,y0+dy*b/10+rng.uniform(-2,2)) for a,b in zip(line[::2],line[1::2])],width,colour)
letter('COFFEE',47,65,71,61,9,chalk)
mark([(58,142),(200,144),(357,142),(453,140)],3,ochre)
ellipse((241,244),(105,68),0,180,7)
ellipse((243,244),(107,12),0,360,5)
ellipse((349,266),(32,24),267,465,5)
ellipse((244,313),(139,10),0,360,4,ochre)
for x0 in [209,246,274]:
    mark([(x0+np.sin(t*.11)*6,218-t) for t in range(55)],3)
letter('2',143,353,80,62,10,ochre)
cv.circle(mask,(222,414),5,ochre,-1,cv.LINE_AA)
letter('50',247,356,63,42,7,ochre)
mark([(121,443),(395,443),(356,429),(395,443),(361,457)],4)
chalky=mask/255.*(1+.12*grain+.076*field(4))[...,None]
finish(15,field(2)*.11+grain*.064,rgba(.158+field(81)*.014+grain*.034,(.83,1,.96))+chalky,.77)
from counter import print_stock
print_stock(maps, rng, field, grain, finger, brushed, scratch, weave)
# Draw the extra faces last so a change in the lettering cannot change the
# grain, paint chips or printing on the rest of the shared surface.
finish_prints(maps[0][3*N:,3*N:],mask,mark,ellipse,letter)
for suffix,buf in zip(('c','n','orm'),maps):
    assert cv.imwrite(str(out/('yard_'+suffix+'.png')),buf[...,::-1])
