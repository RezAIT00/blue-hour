// A 56 1/2 by 35 1/2 inch pushcart. Steel skin folded over a galvanised
// frame, two big wheels on a fixed axle and an 8 inch swivel below the nose.
import {pi,tau,both,steel,zinc,cream,red,black,tyre,pewter,brass,chrome,white,canvas,bronze} from './detail.mjs';
import {service,pendant,water,drinks} from './service.mjs';
const stamped=[1,0xf7f7f4,1,[14,136,484,358]];
const rustRed=[8,0xbb3925], cherry=[13,0xc6291a], mustard=[13,0xf8ae14];

export function cart(m) {
  const {box,hoop,ball,rod,turn,tube,group,fine}=m;
  // Handles and umbrella lean are deliberately asymmetric. The wheels are
  // inset 5 mm into the pavement to account for the crossfall.
  const wheel=(x,y,z,r,w,front)=>{
    const n=fine?(front?13:22):10;
    const axis=[pi/2,0,0];
    if(fine) {
      hoop(tyre,[x,y,z],r-w*.36,w*.36,[0,0,0],n,6,[1,1,1.48]);
      for(const s of both) {
        if (!front && s!==Math.sign(z))continue;
        hoop([2,0x49433d],[x,y,z+s*w*.319],r-w*.121,.0027,[0,0,0],n,4);
        hoop(zinc,[x,y,z+s*w*.41],r-w*.637,.006,[0,0,0],n,4);
      }
    } else rod(tyre,[x,y,z-w*.5],[x,y,z+w*.5],r,n);
    const rr=r-w*.573;
    if(fine)turn(chrome,[x,y,z],[[.003,-.047],[rr-.012,-w*.24],[rr,-w*.38],[rr,w*.38],[rr-.01,w*.26],[.003,.044]],n,axis);
    else rod(steel,[x,y,z-w*.54],[x,y,z+w*.54],rr,n);
    if(!fine)return;
    const s=front?1:Math.sign(z);
    rod(pewter,[x,y,z+s*.04],[x,y,z+s*.058],.032,12);
    rod(zinc,[x,y,z+s*.054],[x,y,z+s*.066],.016,6);
    if(!front)for(let i=0;i<6;i++) {
      const a=i*tau/6,dx=Math.cos(a),dy=Math.sin(a);
      rod([2,0x39312d],[x+.092*dx,y+.092*dy,z+s*.027],[x+.092*dx,y+.092*dy,z+s*.036],.019,7);
      rod(brass,[x+.047*dx,y+.047*dy,z+s*.035],[x+.047*dx,y+.047*dy,z+s*.045],.006,5);
    }
  };
  box(black,[-.062,.253,0],[1.257,.048,.677],.009);
  box(steel,[0,.586,0],[1.431,.646,.683],.023);
  box(zinc,[.431,.68,0],[.56,.443,.898],.008);
  // Diagonal dies formed a diamond pattern. The larger buckles live on
  // the sheet itself. Dents, wipe marks and corrosion are in the stock.
  if(fine) {
    for(const side of both) {
      m.sheet(stamped,7,5,(u,v)=>[.428+side*(u-.5)*.524,.469+.414*v,
        side*(.451+.0013*Math.cos(11*u+v)*Math.sin(7*v+u))]);
      m.sheet(stamped,9,4,(u,v)=>[-.283+side*(u-.5)*.71,.545+.292*v,
        side*(.375+.0008*Math.sin(13*u-3*v)*Math.sin(v*12))]);
    }
    m.sheet(stamped,6,6,(u,v)=>[-.718,.286+.592*v,(u-.5)*.644]);
    m.sheet([13,0xffffff,1,[331,131,170,143]],1,1,(u,v)=>[-.616+.153*u,.651+.121*v-.008*u,.377]);
    m.sheet(stamped,5,5,(u,v)=>[.748,.465+.419*v,.287-.573*u]);
  }
  for(const s of both)wheel(-.353,.193-.008*s,s*.399,.197,.084,false);
  if(fine)rod(black,[-.353,.202,-.42],[-.353,.186,.42],.019);
  group([.523,0,0],[0,-.31,0],()=>{
    wheel(.036,.099,0,.102,.06,true);
    box(pewter,[0,.218,0],[.155,.036,.141],.006);
    for(const s of both)box(zinc,[.013,.155,s*.041],[.061,.145,.009],.004,[0,0,.315]);
    if(fine)rod(brass,[.036,.099,-.053],[.036,.099,.053],.012,6);
  });
  for(const s of both) {
    if(fine) {
      // Closely spaced folded reveals create bright and dark pairs in side light.
      for(const x of [-.698,.134])box(zinc,[x,.583,s*.348],[.023,.644,.014],.006);
      box(black,[-.283,.688,s*.346],[.756,.336,.007]);
      box(steel,[-.283,.69,s*.356],[.743,.325,.012]);
      box(chrome,[-.283,.693,s*.367],[.717,.301,.014],.005);
      box(black,[-.281,.697,s*.379],[.085,.042,.009]);
      box(zinc,[-.281,.697,s*.39],[.066,.037,.016],.006);
      rod(brass,[-.282,.697,s*.39],[-.282,.697,s*.407],.011,10);
      for(const x of [-.568,.02]){
        box(zinc,[x,.529,s*.365],[.081,.034,.009]);
        rod(pewter,[x-.045,.525,s*.38],[x+.045,.525,s*.38],.0085,7);
      }
      for(const x of [.164,.692]) {
        box(chrome,[x,.68,.452*s],[.018,.438,.014],.005);
        for(let k=0;k<5;k++)rod(pewter,[x,.487+.093*k,.452*s],[x,.487+.093*k,.464*s],.0053,6);
      }
      // Smoked metal fold, four breaks over each of the two big wheels.
      for(const [x,y,w,a] of [[-.514,.417,.15,.54],[-.353,.454,.203,0],[-.192,.417,.15,-.54]]) {
        box(steel,[x,y-.008*s,.396*s],[w,.008,.136],0,[0,0,a]);
        box(chrome,[x,y-.008*s-.017,.461*s],[w,.035,.005],0,[0,0,a]);
      }
      for(const x of [-.681,.114,.69])for(let k=0;k<4;k++)
        rod(pewter,[x,.346+.14*k,.341*s],[x,.346+.14*k,.352*s],.004,6);
    }
    // Upright posts of the wind shield and returned handcart grips.
    rod(steel,[-.666,.904,s*.316],[-.666,1.358,s*.316],.013,fine?10:5);
    if(fine) {
      tube(chrome,[[-.71,.753,s*.265],[-.828,.817,s*.265],[-.886,.942,s*.267],[-.971,.99,s*.267]],.0135,7,6);
      rod(tyre,[-.924,.964,s*.266],[-1.059,1.031,s*.266],.021,12);
    } else rod(tyre,[-.7,.753,s*.265],[-1.046,1.023,s*.265],.019,5);
  }
  box(steel,[0,.917,0],[1.446,.045,.914],.009);
  box(zinc,[-.485,1.349,0],[.435,.028,.682],.014);
  box(steel,[-.487,1.335,0],[.453,.014,.707],.006);
  box(black,[-.28,.951,-.068],[.64,.033,.58],.007);
  for(let i=0;i<2;i++) {
    const x=-.435+i*.31;
    box(chrome,[x,.977,-.068],[.304,.033,.56],.015);
    if(fine) {
      box(steel,[x,.993,-.068],[.27,.011,.512],.005);
      tube(pewter,[[x-.052,.995,-.06],[x-.044,1.029,-.06],[x+.044,1.029,-.06],[x+.052,.995,-.06]],.006,10,6);
    }
  }
  // Three sunk pots and a stack of unbleached paper cups.
  for(const [x,z,r,h] of [[.39,-.086,.229,.06],[.122,.283,.099,.037],[.357,.283,.098,.037]]) {
    rod(steel,[x,.927,z],[x,.935+h,z],r,fine?34:10);
    if(fine) {
      hoop(chrome,[x,.936+h,z],r,.0065,[pi/2,0,0],31,4);
      rod(pewter,[x,.927+h,z],[x,.943+h,z],r*.977,34,r*.928);
      tube(black,[[x-.048,.941+h,z],[x-.04,.976+h,z],[x+.04,.976+h,z],[x+.048,.941+h,z]],.007,9,5);
    }
  }
  if(fine) {
    // Nested paper cups. Each curled rim is part of the same turning.
    const cups=[[0,0]];
    for(let j=0;j<8;j++)cups.push([.0465-j*.00045,j*.007],[.0465-j*.00045,j*.007+.0037],[.044-j*.00045,j*.007+.0057]);
    cups.push([.029,.153],[.029,.155],[.026,.155],[.026,.153],[0,.153]);
    turn([8,0xfbebd3],[-.555,.94,.263],cups,17);
    rod(tyre,[-.555,.939,.263],[-.555,.941,.263],.045,18);
    box(zinc,[.728,.676,0],[.035,.434,.607],.008);
    for(const s of both)for(const y of [.49,.704,.86])
      rod(steel,[.745,y,.265*s],[.753,y,.265*s],.006,6);
    for(let j=0;j<5;j++)box(black,[.750,.562+j*.032,0],[.005,.013,.29]);
    for(const z of [-.195,.195]){
      rod(black,[.744,.799,z],[.76,.799,z],.029,12);
      box(red,[.764,.799,z],[.008,.038,.007],.003,[.6,0,0]);
    }
    box(steel,[-.656,1.066,0],[.03,.239,.628],.006);
  }
  for(const [i,c] of [cherry,mustard,[13,0xfff0cf]].entries()) {
    const x=-.046-i*.087,z=.318+Math.sin(i*2.5)*.036;
    if(fine) {
      const dh=[0,.012,-.021][i];
      rod([2,0x433d32],[x,.9388,z],[x,.9406,z],.0342,16);
      turn(c,[x,.94,z],[[0,0],[.029,0],[.034,.004],[.035,.011],[.035,.144+dh],[.034,.153+dh],[.032,.165+dh],
        [.017,.177+dh],[.017,.196+dh],[0,.196+dh]],18);
      turn(white,[x,1.12+dh,z],[[.019,0],[.021,.002],[.021,.016],[.008,.022],[.003,.055]],15);
      rod([2,0x291a14],[x,1.174+dh,z],[x,1.175+dh,z],.0019,6);
    } else rod(c,[x,.94,z],[x,1.145,z],.034,7,.026);
  }
  drinks(m);
  if(fine)service(m);
  pendant(m);
  // Unequal panel tension and piped scallops. Back faces close underneath.
  group([-.075,.935,-.362],[.026,0,-.038],()=>{
    rod(steel,[0,0,0],[0,1.623,0],.017,fine?12:6);
    rod(pewter,[0,.854,0],[0,.926,0],.031,fine?12:6);
    if(fine)rod(bronze,[0,1.599,0],[0,1.671,0],.031,12,.023);
    const panels=10, eaves=1.132, radius=1.066;
    for(let k=0;k<panels;k++) {
      const c=k%2?rustRed:canvas,phi=(k+.5)*tau/panels,delta=tau/panels;
      const point=(u,v)=>{
        const a=phi+(u-.5)*delta,slack=Math.sin(u*pi)*v;
        const r=radius*v*(1-.046*slack);
        return [r*Math.sin(a),1.607-.475*v**1.53-slack*(.036+.004*Math.sin(4*k)),r*Math.cos(a)];
      };
      const hem=(u,t)=>{
        const [x,y,z]=point(u,1), flap=1+t*.022*Math.sin(4.1*k+u*8);
        return [flap*x,y-t*(.144+.041*Math.sin(u*pi)),flap*z];
      };
      m.sheet(c,fine?7:2,fine?5:2,point);
      m.sheet(c,fine?7:2,1,hem);
      if(fine) {
        const rib=[.05,.33,.7,1].map(v=>point(0,v));
        tube(cream,rib,.0045,4,3);
        tube(cream,[0,.25,.5,.75,1].map(u=>hem(u,1)),.0046,6,3);
        water(m,k,hem);
        const middle=point(0,.52);
        rod(zinc,[0,.896,0],middle,.0052,5,.005,true);
        ball(pewter,point(0,1),[.008,.012,.008],5,3);
      }
    }
  });
}
