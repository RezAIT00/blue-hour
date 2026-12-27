"""Embossed steel, illustrated paper stocks and a dish towel.
All lettering is drawn in a small grid here. Shared with the pavement sheet.
"""
import numpy as np
import cv2 as cv

face = dict(A=['06103046','1343'], B=['06003041423303','3344453606'],
    C=['4130100105163645'], D=['06003041453606'], E=['40000646','0333'],
    F=['400006','0333'], G=['41301001051636454323'], H=['0006','4046','0343'],
    I=['0040','2026','0646'], J=['004045361605'], K=['0006','400346'],
    L=['000646'], M=['0600234046'], N=['06004640'], O=['103041453616050110'],
    P=['06003041423303'], R=['06003041423303','2346'], S=['400003434606'],
    T=['0040','2026'], U=['000516364540'], V=['002640'], W=['0014233440'],
    X=['0046','4006'], Y=['002340','2326'], Z=['00400646'])
face.update({'0':face['O'],'1':['112026','0646'],'2':['01103041420646'],
    '3':['00404606','1343'],'4':['400343','3036'],'5':['4000033344453606'],
    '6':['400006464303'],'7':['004016'],'8':['033342413010010305163645443303'],
    '9':['4600000343'],'-':['0343']})
paper=(248,237,200)
navy=(26,49,72)

def letters(buf,word,x,y,step,h,width,co,lean=0):
    for j,char in enumerate(word):
        for line in face.get(char,[]):
            pts=np.array([(x+(j+.10+.192*int(a)+lean*(1-int(b)/6))*step,y+h*int(b)/6)
                          for a,b in zip(line[::2],line[1::2])])
            cv.polylines(buf,[np.rint(pts).astype('i')],False,co,width,cv.LINE_AA)

def print_stock(maps,rng,field,grain,finger,brushed,scratch,weave):
    y,x=np.mgrid[:512,:512].astype('f')
    clip=lambda t:np.clip(t,0,1)
    def stock(i,box,c,h,r,m=0,ao=1):
        dv,du=np.gradient(h)
        n=np.stack([-du,dv,x*0+1],axis=-1)
        n*=.5/np.linalg.norm(n,axis=-1,keepdims=True)
        orm=np.stack(np.broadcast_arrays(x*0+ao,r,m),axis=-1)
        y0,x0=divmod(i,4)
        l,t,w,b=box
        for target,src in zip(maps,(c,n+.5,orm)):
            rect=np.s_[t:t+b,l:l+w]
            target[y0*512:(y0+1)*512,x0*512:(x0+1)*512][rect]=np.uint8(255*clip(src[rect])+.5)
    # Diamond-pressed stainless. The two folds have a narrow nose and
    # stretched cheeks. The pot at the right has pushed a ring into a cheek.
    tx=x+field(52)*.76+.23*field(13)
    ty=y+.22*field(9)+field(47)*.76
    r=np.hypot((tx-390)*.76,ty-237)
    dimple=-1.94*np.exp(-((r-26)/5)**2)-3.7*np.exp(-(r/23)**2)
    a,b=np.abs(np.sin(np.pi*(tx+ty)/89)),np.abs(np.sin(np.pi*(tx-ty)/89))
    pleat=1.55*(a*b)**.65-.59*np.exp(-10*np.minimum(a,b))
    wipe=np.exp(-(np.sin(r*.13+.5*field(35)))**2*4)
    oil=clip(field(32)*.52+.26*field(7)+.47*finger-.33)*(.56+.44*wipe)
    edge=clip((y-422+field(36)*39+field(7)*18)/86)
    streak=clip(.32*field(3,74)+field(15,135)*.3+.16*grain-.19)
    corrosion=clip(.32*field(12)+.27*grain+streak+edge-.81)
    value=.956+.026*brushed-.15*oil-.15*scratch-.18*edge-.08*streak
    c=value[...,None]*np.array([.99,1,1])-corrosion[...,None]*[.26,.41,.51]
    stock(1,(0,119,512,393),c,pleat+.019*brushed-.12*scratch+.052*grain+.68*field(24)+dimple,
          .207+.21*oil+.17*corrosion+.088*scratch+.028*brushed,.944-.29*corrosion,1-.36*edge)
    # Wrap-around labels, type repeated on the side facing the server.
    label=np.zeros((512,512,3),np.uint8)
    for i,(bg,dark,spot,title) in enumerate([
          ((163,36,18),(69,13,13),(247,130,52),'COLA'),
          ((7,76,83),(12,39,41),(147,187,91),'LIME'),
          ((209,89,20),(92,34,19),(249,188,48),'FIZZ')]):
        t=121+96*i
        label[t:t+96,:320]=bg
        for start in (0,160):
            for j in range(6):
                cv.line(label,(start+j*24,t+81),(start+j*24+34,t+13),spot,1,cv.LINE_AA)
            p=(start+82,t+47)
            cv.ellipse(label,p,(52,30),-14,0,360,dark,-1,cv.LINE_AA)
            cv.ellipse(label,p,(52,30),-14,0,360,spot,2,cv.LINE_AA)
            letters(label,title,start+39,t+36,20,21,3,paper,.22)
            letters(label,'SODA',start+68,t+61,6,6,1,spot)
            cv.line(label,(start,t+10),(start+160,t+10),paper,2)
            cv.line(label,(start,t+85),(start+160,t+85),paper,1)
            cv.circle(label,(start+18,t+55),9,spot,-1,cv.LINE_AA)
            cv.line(label,(start+10,t+56),(start+23,t+49),paper,1,cv.LINE_AA)
    label[409:,:320]=(33,73,93)
    for start in (0,160):
        for j in range(5):
            pts=[(k+start,473+int(4*np.sin(k/11))+6*j) for k in range(161)]
            cv.polylines(label,[np.array(pts,'i')],False,(85,162,178),3,cv.LINE_AA)
        letters(label,'WATER',start+19,437,24,21,3,paper)
        letters(label,'STILL',start+60,422,8,8,1,paper)
    label[124:285,324:]=paper
    cv.rectangle(label,(334,136),(500,269),navy,3)
    cv.rectangle(label,(338,140),(496,169),navy,-1)
    letters(label,'VENDOR',351,147,21,15,2,paper)
    letters(label,'72-518',349,185,22,28,3,navy)
    for j in range(4):
        cv.line(label,(352,226+j*8),(445-j%2*22,226+j*8),navy,2)
    cv.circle(label,(468,239),17,(157,79,52),-1,cv.LINE_AA)
    letters(label,'26',457,235,10,10,1,paper)
    stock(13,(0,121,512,391),label/255.*(1+.024*grain[...,None]),.022*grain+.035*field(5),
          np.where(x<320,.231,.59)+.07*finger,np.where(x<320,.19,0))
    # Kitchen cloth. Two mismatched red woven bands near the fraying hem.
    stain=clip(.36*field(19)+.12*field(4)+.3*oil+.17*grain-.24)
    band=np.minimum(abs(x-355),abs(x-489))<4
    red=band|(abs(y-326)<6)|(abs(y-342)<2)
    c=np.where(red[...,None],np.array([.72,.138,.083]),np.array([.92,.83,.67]))
    c=c*(.97+.048*weave+.038*grain)[...,None]-stain[...,None]*[.26,.40,.49]
    stock(13,(324,285,188,227),c,.12*weave+.085*grain+.43*field(29),.76-.29*stain)
    # Tile 14. Thermal paper curled from the hot bar and folded into a pocket,
    # ride stubs, shop hours, an old key return notice underneath.
    labels=np.zeros((512,512,3),np.uint8)
    labels[:]=[241,231,215]
    letters(labels,'DELIVERY',19,157,23,21,3,navy)
    letters(labels,'NOTE 34',43,195,19,17,2,navy)
    cv.line(labels,(20,227),(189,227),navy,3)
    for i in range(11):
        cy=249+i*13
        for dx in (22,129):
            cv.line(labels,(dx,cy),(dx+int(rng.uniform(24,61)),cy+1),navy,3)
    letters(labels,'28-30',68,407,23,19,2,navy)
    for j in range(46):
        dx=20+j*4
        if rng.random()>.22:cv.line(labels,(dx,451),(dx,477),navy,int(rng.integers(1,4)))
    labels[120:257,220:360]=(156,47,25)
    letters(labels,'RETURN',232,150,18,20,2,paper)
    letters(labels,'KEYS',241,190,24,31,4,paper)
    labels[120:257,360:]=(21,72,78)
    letters(labels,'OPEN',379,154,26,33,3,paper)
    letters(labels,'9-6',399,208,18,15,2,paper)
    labels[257:,220:]=paper
    letters(labels,'COFFEE',247,288,38,43,5,navy,.09)
    letters(labels,'TEA',266,348,22,27,4,navy)
    for i,sy in enumerate([355,394,424,455]):
        cv.line(labels,(361,sy),(463,sy),navy,3)
        cv.line(labels,(264,sy+39),(316,sy+39),navy,3)
    stain=clip(.49*field(41)+.53*field(14)+.52*grain-.87)
    stock(14,(0,120,512,392),labels/255.*(1-.48*stain[...,None]),.115*grain+field(38)*.58,.35+.42*stain)
    # Centre of the belly at (368,455). Sheet U follows the dough.
    # A narrow split shows torn pale crumb between the two toasted lips.
    mist=field(2)
    pocket=clip((.73*mist+.42*field(1)-.86)*1.55)
    fleck=clip(2.18*(field(1.3)+.51*field(1)-1.95))
    baked=clip(.34+.24*field(27)+.17*field(6)+.1*grain+.12*np.cos((y-455)*.121))
    ridge=y-455-(.082*(x-368)+1.19*field(8)+.51*mist+1.46*np.sin(.203*x))
    reach=clip(1-((x-368)/35)**2)
    gap=4.85*reach+1.31*field(6)+.56*mist
    split=clip((gap-np.abs(ridge)+.55)*1.7)*clip(4*reach)
    lip=clip(1.63-np.abs(np.abs(ridge)-gap-1.29)) * clip(4*reach)
    c=np.array([.833,.46,.173])-(baked[...,None]-.37)*[.344,.321,.155]
    c=c-(.09*pocket+.082*lip)[...,None]*[1,.75,.45]
    crumb=np.array([1,.822,.549])-(.16*pocket+.032*grain)[...,None]
    c=c*(1-split[...,None])+crumb*split[...,None]+fleck[...,None]*[.38,.648,.879]
    h=.21*field(3)+.41*fleck+.101*grain-.26*pocket-.85*split+.34*lip
    stock(14,(220,402,292,110),c,h,.776+.089*split+.058*baked+.043*grain)

    # Quartered oak for the board. Run this strip up both stiles with
    # the tide line rolled round all four faces just over the iron shoe.
    line=y+field(108,12)*1.3+.27*field(8,7)
    annual=.031*np.cos(.369*line+.74*field(112,13))+.014*field(54,2)
    flecks=.019*field(13,1)+.011*grain
    sap=np.exp(-np.abs(field(88,2)-.22)*6)*clip(field(85,21)+.2)
    tide=x-48-6*field(19,13)-2.4*field(3,3)-.8*grain
    soaked=clip(.5-.071*tide)
    stain=np.exp(-.43*np.abs(tide))
    scuff=clip((np.abs(y-78)-24+2*mist)*.63)*clip(field(32,2)+.15)
    wood=(.867+annual+flecks-.054*sap-.216*soaked-.124*stain+.12*scuff)
    c=wood[...,None]*np.array([1,.984,.958])+scuff[...,None]*[0,.05,.12]
    h=.07*field(21,1)+.077*field(89,3)+.023*grain-.11*sap-.025*scuff
    stock(14,(0,39,512,81),c,h,.518+.04*field(31,4)-.26*soaked+.071*scuff)
