// The blade's last stroke pushes water out to the end of its travel. Only
// a few sections of this broken meniscus catch the reflection at one time.
import {skin,line} from './coach.mjs';
import {orient,X,Y,Z} from './geometry.mjs';
export function traces(g,glass,d,screen,van=false) {
  const blades=d<0?[-.735,.089]:[-.229];
  for(const [j,pivot] of blades.entries()) {
    const span=d<0?(van?.741:.676):.668;
    for(let i=0;i<30;i++){
      if((i+5*j)%9===1||i===19)continue;
      const angle=(d<0?1.304:1.849)/30;
      const p=(t,v)=>{
        const a=.135+angle*(i+t);
        const u=pivot+span*Math.cos(a)+v*.0033;
        const h=.048+(d<0?.791:.856)*Math.sin(a)+v*.0034*Math.sin(a);
        const q=screen(u,h);
        q[2]+=d*(.001+.00085*(1-v*v));
        q[1]+=.00069;
        return q;
      };
      skin(g,glass,0x7f9090,[-1,0,1].map(k=>[p(.009,k),p(i%7?.986:.74,k)]),d>0);
    }
  }
}

// A service slip against the dashboard, with a folded edge and ink stamp.
export function permit(g,trim,screen){
  const point=(u,v,offset)=>{
    const a=screen(.548+u*.198,.079+v*.169+u*.014);
    a[2]+=offset+.003*u*v;
    a[1]-=.003;
    return a;
  };
  const patch=(u0,u1,v0,v1,offset,colour)=>skin(g,trim,colour,
      [v0,v1].map(v=>[u0,u1].map(u=>point(u,v,offset))),true);
  patch(0,1,0,1,.012,0xddd7ba);
  patch(0,1,.742,.981,.011,0x6b4933);
  patch(.062,.31,.112,.647,.011,0x50605d);
  for(let j=0;j<4;j++)patch(.38,.78+.042*j,.18+j*.12,.21+j*.12,.011,0x484d49);
}

// Half-zipped canvas bag, two loops and a manila envelope angled forward
// against the seat back. Set below the rear headrests of the saloon.
export function baggage(g,trim){
  const q=orient(Y,.197);
  g.box(trim,0xac7649,[-.333,.813,.539],[.508,.353,.321],q,.067);
  g.box(trim,0x785331,[-.328,.958,.544],[.482,.06,.295],q,.024);
  g.box(trim,0xc1ac82,[-.347,.991,.544],[.454,.01,.02],q);
  for(const z of [.421,.661]){
    const loop=line(12,t=>[-.326+.142*Math.cos(Math.PI*t),.967+.174*Math.sin(Math.PI*t),z+.034*t]);
    for(let j=0;j<12;j++)g.rod(trim,0x65472f,loop[j],loop[j+1],.014,6,.014,true);
  }
  g.box(trim,0xd0b381,[-.046,.927,.646],[.262,.458,.032],orient(Z,.189).multiply(orient(X,.084)),.006);
  g.box(trim,0xbb9d67,[-.073,1.077,.646],[.269,.099,.044],orient(Z,.189).multiply(orient(X,.084)));
}
