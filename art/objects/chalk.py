"""Three more window signs in the coffee shop's hand. All sizes in a
512-square sketch, sampled down to the board's quadrant on the yard page."""
import cv2 as cv
import numpy as np

ivory=(249,240,210)
rose=(248,141,132)
leaf=(136,218,168)
gold=(250,185,82)
blue=(146,211,224)

# Stroke endpoints in the same eight by ten letter grid as the coffee board.
extra={
    'L':[[0,0,0,10,8,10]],
    'W':[[0,0,1,10,4,5,7,10,8,0]],
    'R':[[0,10,0,0,6,0,8,2,8,3,6,5,0,5],[4,5,8,10]],
    'S':[[8,1,6,0,2,0,0,2,0,4,2,5,6,5,8,6,8,8,6,10,2,10,0,9]],
    'T':[[0,0,8,0],[4,0,4,10]],'K':[[0,0,0,10],[8,0,0,6],[3,4,8,10]],
    'Y':[[0,0,4,5,8,0],[4,5,4,10]],'A':[[0,10,4,0,8,10],[2,6,6,6]],
    'P':[[0,10,0,0,6,0,8,2,8,4,6,6,0,6]],'U':[[0,0,0,8,2,10,6,10,8,8,8,0]],
    'D':[[0,10,0,0,4,0,8,3,8,7,4,10,0,10]],'H':[[0,0,0,10],[8,0,8,10],[0,5,8,5]],
}

def bouquet(mark,ellipse,letter):
    letter('FLOWERS',48,52,61,59,10,ivory)
    mark([(65,132),(176,130),(247,134),(424,132)],4,leaf)
    # The bunch is tied below the lowest leaf. Stems cross above the knot.
    for x,y,r,c,n in [(172,216,37,rose,7),(309,192,34,gold,8),(365,259,31,ivory,7),
                      (221,277,34,gold,8),(242,185,29,ivory,6),(284,255,42,rose,8)]:
        mark([(x,y+20),((x+257)//2,315),(248,374),(246+(244-x)//6,438)],6,leaf)
        t=np.linspace(0,2*np.pi,120)
        d=r*(.80+.21*np.cos(n*t))+.7*np.sin(t*13)
        mark(list(zip(x+d*np.cos(t)*1.27,y+d*np.sin(t))),7,c)
        ellipse((x,y),(9,7),0,360,6,gold if c!=gold else ivory)
    for tip,base in [((102,259),(222,336)),((129,316),(240,353)),((388,313),(265,349))]:
        x,y=tip
        mark([tip,(x+15 if x<245 else x-18,y+31),base,
              ((x+base[0])//2,y+6),tip],6,leaf)
    mark([(226,377),(264,373),(266,383),(229,386),(224,376)],6,rose)
    mark([(237,380),(185,368),(174,384),(189,391),(237,380),(185,413)],5,rose)
    mark([(260,379),(306,360),(325,370),(316,388),(259,379),(313,408)],5,rose)
    mark([(162,427),(70,423),(104,407),(69,423),(98,440)],7,ivory)

def keys(mark,ellipse,letter):
    letter('KEYS',85,54,91,83,13,gold)
    letter('CUT',135,366,86,74,12,ivory)
    # An old warded key. The teeth are drawn perpendicular to the shank.
    a=-.39
    def point(x,y):
        return (int(149+x*np.cos(a)-y*np.sin(a)),int(279+x*np.sin(a)+y*np.cos(a)))
    for r,w in [(60,10),(26,7)]:
        ellipse((149,279),(int(r*1.12),r),0,360,w,gold)
    mark([point(x,y) for x,y in [(65,-14),(272,-14),(272,58),(246,58),(246,31),
          (222,31),(222,49),(199,49),(199,14),(65,14)]],9,gold)
    mark([point(86,1),point(209,1)],4,ivory)
    for i in [75,88,251]:
        mark([point(i,-17),point(i,13 if i<240 else 37)],5,ivory)
    for x,y,scale in [(111,177,19),(392,322,23),(344,337,9)]:
        mark([(x,y-scale),(x,y+scale)],5,blue)
        mark([(x-scale,y),(x+scale,y)],4,blue)
    mark([(132,454),(235,458),(379,453)],4,gold)

def soup(mark,ellipse,letter):
    letter('SOUP',77,53,94,75,12,rose)
    letter('OF',126,151,52,33,6,ivory)
    letter('THE',248,151,52,33,6,ivory)
    letter('DAY',132,392,89,57,9,ivory)
    mark([(68,170),(108,168)],6,gold)
    mark([(411,169),(457,166)],6,gold)
    ellipse((235,278),(157,20),0,360,7,ivory)
    ellipse((238,282),(139,10),0,180,6,rose)
    mark([(82,284),(111,317),(153,342),(195,353),(204,363),(268,363),
          (278,352),(321,341),(366,316),(390,281)],9,blue)
    mark([(131,315),(196,327),(244,330),(311,324)],5,blue)
    for i,dx in enumerate([157,218,274]):
        mark([(dx+9*np.sin((t+8*i)*.12),251-t) for t in range(49)],6,ivory)
    mark([(329,272),(427,205),(441,211),(439,216),(342,272)],7,gold)
    mark([(384,421),(450,420),(425,405),(451,420),(427,435)],6,rose)

def finish_prints(page,mask,mark,ellipse,letter):
    rng=np.random.default_rng(91225)
    y,x=np.mgrid[:512,:512].astype('f')
    for i,(drawing,turn) in enumerate(((None,0),(bouquet,3.7),(soup,-2.8),(keys,2.1))):
        if drawing:
            mask.fill(0)
            drawing(mark,ellipse,letter)
        # Blunted chalk, a thumb smear, and traces of an earlier price.
        graze=rng.standard_normal((512,512)).astype('f')
        p=cv.resize(rng.standard_normal((39,12)).astype('f'),(512,512),interpolation=cv.INTER_CUBIC)
        writing=cv.warpAffine(mask,cv.getRotationMatrix2D((256,256),turn,1),(512,512))
        dust=cv.GaussianBlur(writing,(25,25),5)
        ox,oy=[(88,311),(394,342),(193,141),(339,287)][i]
        wiped=np.exp(-((x-ox+.48*(y-oy))**2/9500+(y-oy)**2/2800))
        fade=np.clip(1+.135*graze+.062*p-wiped*.41,.37,1.14)
        tone=np.array([(32,39,38),(32,44,41),(40,39,38),(34,39,45)][i])
        slate=tone+(6*graze+2.3*p+14*wiped)[...,None]
        co=slate+writing*fade[...,None]+dust*.09
        small=cv.resize(np.clip(co,0,255).astype('uint8'),(256,256),interpolation=cv.INTER_AREA)
        u,v=256*(i%2),256*(i//2)
        page[v:v+256,u:u+256,:]=small
