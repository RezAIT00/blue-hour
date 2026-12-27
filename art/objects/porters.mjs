// A hand truck at rest. Measured from the axis of the lower frame.
// The lock runs from the loop and around the near wheel through a leg.
import {Vector3,Quaternion,CatmullRomCurve3} from 'three';
import {pi,tau,both,steel,black,pewter,chrome,tyre,bronze,brass,red,zinc,white,straw,pine} from './detail.mjs';

export function trolley(m){
  const {rod,box,hoop,tube,group,fine}=m;
  const frame=[3,0x366259],faded=[3,0x79938a],rusty=[9,0x7a5035];
  box(steel,[0,.006,.101],[.457,.012,.191],.003);
  for(const side of both) {
    const x=.171*side;
    box(frame,[x,.539,0],[.036,1.058,.042],.006);
    box(steel,[x,.543,.022],[.015,1.028,.005]);
    rod(zinc,[x,.063,0],[x,.129,-.147],.017,7);
    rod(frame,[x,.24,0],[x,.129,-.147],.019,7);
    if(fine) {
      for(const h of [.044,.091,.245,.587,.934,.994]){
        rod(zinc,[x,h,.018],[x,h,.028],.007,8);
        rod(steel,[x,h,-.018],[x,h,-.03],.008,6);
      }
      for(let i=0;i<3;i++)box(faded,[x-.012*side,.557+i*.016,.021],[.009,.006,.003]);
    }
    const pos=[side*.224,.123,-.146];
    group(pos,[0,pi/2,0],()=>{
      if(!fine){
        rod(tyre,[0,0,-.038],[0,0,.038],.127,10);
        rod(zinc,[0,0,-.042],[0,0,.042],.07,9);
        return;
      }
      hoop(tyre,[0,0,0],.094,.033,[0,0,0],25,8,[1,1,1.23]);
      for(let i=0;i<29;i++){
        const a=i*tau/29;
        box([2,0x3f4039],[Math.sin(a)*.126,Math.cos(a)*.126,0],[.016,.007,.036],0,[0,i%2?.26:-.26,-a]);
      }
      m.turn(red,[0,0,0],[[.013,-.035],[.057,-.026],[.067,-.032],[.068,.033],[.054,.027],[.025,.039],[.012,.039]],20,[pi/2,0,0]);
      const v=side*.034;
      hoop(steel,[0,0,v],.063,.003,[0,0,0],22,5);
      rod(zinc,[0,0,v],[0,0,v*1.31],.023,10);
      rod(rusty,[0,0,v],[0,0,v*1.42],.015,6);
      for(let i=0;i<5;i++){
        const p=.043*Math.cos(tau*i/5),q=.043*Math.sin(tau*i/5);
        rod(pewter,[p,q,v*.82],[p,q,v*1.03],.005,6);
      }
    });
  }
  rod(pewter,[-.262,.126,-.146],[.262,.126,-.146],.012,8);
  const grip=[[-.171,1.006,0],[-.171,1.18,-.079],[-.126,1.226,-.101],
    [0,1.232,-.102],[.128,1.225,-.101],[.171,1.18,-.079],[.171,1.006,0]];
  tube(frame,grip,.015,fine?21:7,fine?9:4);
  if(fine)tube(black,grip.slice(2,5),.022,9,9);
  for(const y of [.159,.363,.577,.79,.987]){
    box(frame,[0,y,0],[.341,.048,.036],.005);
    if(fine)box(faded,[0,y+.012,.019],[.302,.004,.003]);
  }
  if(!fine)return;
  for(let i=0;i<8;i++)box(pewter,[.05*(i-3.5),.013,.101],[.007,.002,.169]);
  const wire=new CatmullRomCurve3([[.206,.18,-.189],[.228,.238,-.234],[.224,.304,-.076],
    [.168,.528,.047],[.117,.588,.042],[.109,.61,-.035],[.185,.516,-.071],
    [.218,.359,-.183],[.223,.316,-.266],[.225,.235,-.285]].map(v=>new Vector3(...v)));
  const n=Math.round(wire.getLength()/.0221),axes=wire.computeFrenetFrames(n,false);
  const ex=new Vector3(1,0,0);
  for(let i=0;i<=n;i++){
    const p=wire.getPointAt(i/n),q=new Quaternion().setFromUnitVectors(ex,axes.tangents[i]);
    group(p.toArray(),q,()=>hoop(i%6?pewter:rusty,[0,0,0],.0091,.00256,[i*pi/2+.27+.018*i,0,0],9,4,[1.62,1,1]));
  }
  hoop(chrome,[.229,.215,-.24],.031,.0048,[0,pi/2,0],18,5,[1.54,1,1]);
  box(brass,[.229,.185,-.266],[.025,.045,.059],.006);
  rod(black,[.237,.178,-.267],[.243,.178,-.267],.005,9);
}

function milk(m,base,tone) {
  const {box,group,fine}=m;
  const ink=[3,tone],stamp=[3,tone,.63];
  group([0,base,0],[0,base*.126,0],()=>{
    box(stamp,[0,.008,0],[.316,.016,.316],.005);
    for(let side=0;side<4;side++)group([0,0,0],[0,side*pi/2,0],()=>{
      box(ink,[0,.266,.156],[.33,.024,.018],.004);
      box(ink,[0,.176,.156],[.33,.051,.014],.003);
      if(!fine){
        box(stamp,[0,.081,.15],[.31,.14,.014]);
        box(ink,[.145,.22,.15],[.031,.058,.019]);
        box(ink,[-.145,.22,.15],[.031,.058,.019]);
        return;
      }
      box(ink,[0,.025,.156],[.33,.024,.017],.003);
      box(ink,[-.148,.145,.148],[.031,.252,.031],.004);
      for(const s of both)box(ink,[s*.099,.226,.154],[.087,.061,.011],.005);
      for(const h of [.043,.151,.193,.249,.276])box(ink,[0,h,.162],[.318,.005,.007]);
      for(let j=-4;j<=4;j++) {
        const x=j*.029;
        for(const s of both) {
          const half=.053, a=Math.max(-half,-.139-x),b=Math.min(half,.139-x);
          box(ink,[x+(a+b)*.5,.096+s*(a+b)*.5,.154],[.0062,(b-a)*Math.SQRT2,.011],0,[0,0,-s*pi*.25]);
        }
      }
      for(let k=0;k<4;k++)box(stamp,[-.116+.02*k,.176,.164],[.014,.013,.003]);
    });
  });
}

export function dairy(m) {
  milk(m,-.003,0x7a2b24);
  milk(m,.27,0x175350);
}
export function broom(m){
  const {rod,box,group,rand,fine}=m;
  const head=[5,0x945a29],shade=[7,0x947451];
  group([0,.005,0],[0,0,.282],()=>{
    rod(pine,[0,.126,0],[0,1.457,0],.012,fine?12:5);
    rod(red,[0,1.318,0],[0,1.467,0],.014,fine?11:5);
    box(head,[0,.122,0],[.338,.04,.056],.011);
    box(bronze,[0,.154,0],[.057,.048,.041],.012);
    if(fine) {
      for(let i=0;i<54;i++){
        const x=(i/53-.5)*.301;
        for(const side of both){
          const lo=x*.334+.009*rand();
          rod(rand()>.3?straw:shade,[x,.111,.014*side],[1.144*x,-lo,.024*side+.009*rand()],.006,5,.011,true);
        }
      }
      for(const side of both)rod(zinc,[.091*side,.134,0],[.003*side,.247,0],.004,6);
    }else box(shade,[0,.05,0],[.315,.106,.054],0,[0,0,-.282]);
  });
}
