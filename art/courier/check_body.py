import figure as fg, look, numpy as np
g=fg.build(); tri=np.concatenate([g.f[:,[0,1,2]],g.f[:,[0,2,3]]])
a=fg.skin(g,fg.fk(g,{})); b=fg.skin(g,fg.fk(g,fg.model_turns()))
P=[(g.v+[-1.3,0,0],tri,(.5,.35,.3),.2),(a,tri,(.5,.35,.3),.2),(b+[1.3,0,0],tri,(.5,.35,.3),.2)]
print(look.sheet(P,'work/body.png',views=((0,1.1,-5),(-2.5,1.3,-4.5)),mm=36,size=(1000,800),radius=2.2))
