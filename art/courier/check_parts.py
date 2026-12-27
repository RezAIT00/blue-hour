import sys, numpy as np, figure as fg, parts, look
g=fg.build(); COL={'helmet':(.62,.61,.58),'rubber':(.03,.03,.03),'visor':(.02,.022,.025),'aluminium':(.6,.6,.6),'titanium':(.45,.36,.33),'steel':(.35,.35,.35),'copper':(.7,.32,.18),'brass':(.7,.5,.2),'leather':(.12,.065,.04),'webbing':(.05,.05,.05),'cardboard':(.4,.27,.155),'paper':(.7,.65,.55),'dial':(.8,.78,.7),'needle':(.7,.05,.03)}
P=parts.helmet()+parts.boots(g)+parts.pack(g)+parts.parcel()
n=0
for a,m,(x,t),b in P: n+=len(t)
print(len(P),'parts',n,'triangles'); by={}
for a,m,(x,t),b in P: by[m]=by.get(m,0)+len(t)
print(by)
Q=[(x,t,COL[m],.5) for a,m,(x,t),b in P]
look.sheet(Q,'work/pack.png',views=((-.9,1.5,1.0),(.0,1.45,1.35),(-1.3,1.3,-.1)),target=(0,1.27,.2),mm=60,size=(850,850),radius=.7,sun=(-.6,.6,.6))
H=[(x,t,COL[m],.6) for a,m,(x,t),b in P if b is 'head']
look.sheet(H,'work/helmet.png',views=((-.55,1.72,-.75),(-.95,1.66,-.03),(-.6,1.75,.7),(0,1.6,-.95)),target=(0,1.635,-.03),mm=75,size=(560,560),radius=.35)
B=[(x,t,COL[m],.4) for a,m,(x,t),b in P if a[:4] in('boot','sole','lace')]
look.sheet(B,'work/boots.png',views=((-.8,.5,-.8),(-1.1,.15,-.05),(-.4,-.6,-.6)),target=(0,.12,-.05),mm=60,size=(600,500),radius=.5)
