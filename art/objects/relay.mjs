// The back of the letter box is toward the pavement. The end facing
// Grand is seen across the whole of the wet-street match. Metres, +Y up.
import {pi,both,tyre,steel,zinc,brass,pewter,black} from './detail.mjs';
const rubbed=[1,0xb3aba0], older=[3,0x35473b], returned=[3,0x6c7864];
const slips=[[14,0xebe6d8,1.14,[226,130,127,119]],[14,0xeee3cd,1.14,[229,269,269,124]],
  [14,0xefe4d6,1.08,[367,131,138,117]],[14,0xb79e7a,1.13,[14,214,189,107]]];

// Paper delaminates from the face and curls away along the torn edge.
// The gutter of adhesive and the ragged line in the print share a contour.
function sticker(m,k,x,y,z,w,h,angle) {
  m.group([x,y,z],[0,0,angle],()=>{
    const left=Array.from({length:17},()=>m.rand());
    const sample=(u,v)=>{
      const rough=left[Math.round(u*16)],notch=Math.exp(-Math.pow((u-.36)*6,2));
      return v*(.71+.234*u-.22*notch+.131*rough)+(1-v)*.012*rough;
    };
    for(const side of [0,1]){
      m.sheet(side?slips[k]:[6,0xbdb29a],16,4,(u,v)=>{
        const top=sample(u,v),peel=Math.pow(u*v,6);
        return [(u-.5)*w,h*(top-.5)+.003*(1-side)*v,
          .0007+.00065*side+.007*peel*side+.00041*Math.sin(17*u+2*v)];
      });
    }
    // One strip of paper remains above the tear.
    m.sheet([6,0xbdb29a],8,1,(u,v)=>[(u-.5)*w,.52*h-.004*v*left[Math.round(u*16)],.0007]);
  });
}
function turnSlot(m,x,y,z,r=.006) {
  m.rod(zinc,[x,y,z],[x,y,z+.003],r,9);
  m.box(black,[x,y,z+.0031],[1.42*r,.001,.0007],0,[0,0,Math.sin(x*53+y*41)]);
}
function lostPaint(m,x,y,z,length,k,vertical=false){
  m.group([x,y,z],[0,0,vertical?pi*.5:0],()=>{
    for(let i=0;i<k;i++){
      const a=(m.rand()-.5)*length, w=.002+(m.rand()**3)*.022, h=.0006+.0024*m.rand();
      const rim=(u,v)=>h*((v-.5)*(.16+Math.sin(u*pi))+.34*Math.sin(9*u+i));
      m.sheet(i%3?[3,0x81715a]:[3,0x824632],6,1,(u,v)=>[a+w*1.22*(u-.5),1.66*rim(u,v),.00038]);
      if(i%4)m.sheet(rubbed,6,1,(u,v)=>[a+w*(u-.5),rim(u,v),.00062]);
    }
  });
}

export function servicePanels(m,paint,edge) {
  const {box,rod,tube,group,fine,sheet}=m;
  // Folded back with two panels. A small upper door takes the lock.
  group([0,0,-.292],[0,pi,0],()=>{
    if(!fine) {
      box(older,[0,.539,.004],[.624,.009,.004]);
      box(edge,[0,.75,.004],[.45,.023,.005]);
      return;
    }
    for(const [centre,h] of [[.288,.482],[.668,.25]]){
      box(tyre,[0,centre,.003],[.632,h,.009],.006);
      box(edge,[0,centre,.008],[.624,h-.01,.012],.005);
      box(paint,[0,centre,.014],[.595,h-.038,.007],.003);
      for(const sign of both) {
        rod(older,[sign*.312,centre-.043,.012],[sign*.312,centre+.043,.012],.009,9);
        for(const t of both)turnSlot(m,sign*.304,centre+.5*t*(h-.03),.013);
      }
    }
    // Reinforcing folds in the sheet and rain guard above the latch.
    for(const s of both)box(edge,[.097*s,.287,.018],[.009,.321,.006],.002);
    box(older,[0,.722,.026],[.286,.052,.019],.004);
    box(edge,[0,.753,.032],[.316,.012,.048],.003, [.142,0,0]);
    box(rubbed,[0,.75,.055],[.307,.004,.003]);
    rod(steel,[0,.716,.032],[0,.716,.044],.021,15);
    rod(brass,[0,.716,.044],[0,.716,.047],.014,12);
    box(black,[0,.716,.047],[.003,.019,.002]);
    sticker(m,1,-.206,.629,.0175,.107,.065,.112);
    sticker(m,3,-.168,.604,.019,.078,.037,-.139);
    lostPaint(m,0,.785,.014,.57,17);
    lostPaint(m,-.299,.317,.014,.413,11,true);
  });
  // Folded semicircular end plates. Mapping the grain across each face
  // instead of down the gauge of the sheet keeps the paint in proportion.
  for(const s of both)group([s*.346,0,0],[0,s*pi/2,0],()=>{
    const radius=.292;
    sheet(paint,fine?32:8,1,(u,v)=>{
      const a=(u-.5)*pi;
      return [radius*Math.sin(a),.812+v*.292*Math.cos(a),.002];
    });
    if(!fine) {
      box(older,[0,.921,.005],[.309,.111,.007]);
      box(edge,[0,.891,.023],[.168,.019,.027]);
      return;
    }
    const arc=Array.from({length:17},(_,i)=>{
      const t=i*pi/16;
      return [radius*Math.cos(t),.812+radius*Math.sin(t),.006];
    });
    tube(edge,arc,.0053,32,5);
    // Rain eats away the paint under the folded lip. The discoloured
    // undercoat is wider than the bright slivers that break through it.
    for(let j=0;j<17;j++) {
      const a=.19+2.7*m.rand(),length=.018+.087*m.rand();
      for(const layer of [0,1])sheet(layer?rubbed:[3,0x90664b],7,1,(u,v)=>{
        const t=a+length*(layer?.11+.77*u:u);
        const rr=.292+(v-.5)*(.0035-.0019*layer)*(.45+.55*Math.sin(u*pi))+.00048*Math.sin(17*u);
        return [rr*Math.cos(t),.812+rr*Math.sin(t),.01131+layer*.00033];
      });
    }
    box(edge,[0,.815,.012],[.579,.018,.016],.004);
    for(let i=1;i<10;i++){
      const a=i*pi/10;
      turnSlot(m,.271*Math.cos(a),.814+.271*Math.sin(a),.002,.0052);
    }
    // The inspection flap breaks the sky line reflected across the cheek.
    box(tyre,[0,.919,.005],[.34,.143,.009],.006);
    box(older,[0,.849,.015],[.334,.006,.028],.002);
    box(rubbed,[0,.85,.028],[.325,.004,.004]);
    for(const t of both)box(older,[t*.167,.92,.014],[.005,.14,.023],.002);
    // Tilt the flap about the hinge. Leave a narrow dark opening underneath.
    group([0,.99,.014],[-.134,0,0],()=>group([0,-.99,-.014],[0,0,0],()=>{
      box(edge,[0,.93,.009],[.329,.12,.011],.005);
      box(paint,[0,.93,.014],[.308,.104,.009],.003);
      for(const t of both){
        const u=t*.113;
        rod(older,[u-.032,.99,.014],[u+.032,.99,.014],.009,10);
        rod(pewter,[u-.034,.99,.014],[u+.034,.99,.014],.0031,7);
        for(const j of both)turnSlot(m,u+.022*j,.97,.0185,.0052);
        box(older,[t*.086,.909,.022],[.032,.055,.008],.004);
        for(const j of both)turnSlot(m,t*.086,.909+j*.018,.026,.0035);
        rod(rubbed,[t*.086,.909,.025],[t*.086,.909,.037],.0083,11);
      }
      tube(zinc,[[-.086,.909,.024],[-.086,.909,.042],[-.081,.909,.054],[-.064,.909,.058],
        [.062,.909,.058],[.081,.909,.054],[.086,.909,.042],[.086,.909,.024]],.0065,18,8);
      box(rubbed,[0,.908,.058],[.131,.017,.014],.006);
      lostPaint(m,0,.873,.015,.282,16);
      lostPaint(m,0,.982,.015,.275,8);
    }));
    // Pressed lower part. The body stands 17 mm outside the end plate.
    box(older,[0,.527,.02],[.504,.532,.007],.003);
    box(edge,[0,.527,.023],[.491,.52,.009],.004);
    box(paint,[0,.527,.027],[.469,.498,.007],.003);
    for(const t of both)for(const u of both)turnSlot(m,.238*t,.527+.252*u,.027);
    for(let i=0;i<3;i++)box(edge,[.087,.62+i*.029,.036],[.169,.012,.022],.004,[.27,0,0]);
    sticker(m,0,-.124,.701,.0305,.116,.116,-.135);
    sticker(m,1,-.086,.634,.0325,.152,.075,.249);
    sticker(m,3,.121,.453,.0305,.129,.056,-.068);
    lostPaint(m,-.233,.551,.031,.379,7,true);
    lostPaint(m,0,.816,.02,.549,8);
  });
}
