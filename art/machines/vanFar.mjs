import { skin, line, mix } from './coach.mjs';
import { signs } from './geometry.mjs';

// Reuse the panel stations, crown, and the original windscreen. A coarse
// closed box used to change the width of the van in a single frame.
export function farBody(g,paint,xAt,rim,open) {
  const c='coarse_carPaint',p='coarse_plastic',d='coarse_rubber';
  const patch=(rows,flip=false)=>skin(g,c,paint,rows,flip);
  const rail=[[-.85,2.004],[-.83,2.081],[-.753,2.138],[0,2.173],
    [.753,2.138],[.83,2.081],[.85,2.004]];
  const flow=[[-1.144,-.055],[-1.022,0],[.88,.018],[2.43,0],[2.557,-.059]];
  patch(flow.map(([z,dh])=>rail.map(([x,y])=>[x,y+dh,z])),true);
  patch([rail.map(([x,y])=>[x,y-.059,2.557]),rail.map(([x])=>[x,2.01,2.558])],true);
  for(const s of signs) {
    const zList=[-2.561,-2.39,-2.1,-1.94,-1.67,-1.38,-1.251,-.32,1.054,1.277,1.411,1.696,1.997,2.118,2.398,2.555];
    patch([0,.44,.89,1].map(t=>zList.map(z=>{
      const top=z< -1.85?mix(1.025,1.291,(z+2.554)/.704):1.291;
      const x=xAt(mix(rim(z),top,t))-.065*Math.max(0,(Math.abs(z)-2.39)/.18)**2;
      return [s*x,mix(rim(z),top,t),z];
    })),s>0);
    patch([1.291,1.379,1.696,1.923,2.026].map(y=>
      [-.33,.118,1.055,2.391,2.555].map(z=>[s*(xAt(y)-(z>2.4?.061:0)),y,z])),s>0);
    for(const z of [-.33,1.055]){
      g.box(d,0x222426,[s*.958,.856,z],[.019,.886,.017]);
      g.rail(d,0x454746,[s*.961,1.275,z],[s*.817,2.034,z],.02,.014);
    }
    g.box(d,0x242829,[s*.967,1.13,-.526],[.032,.062,.255]);
    // Roll the rear corner into the lamp reveal.
    const heights=[.41,.853,1.34,1.71,2.029];
    patch(heights.map(y=>[ [s*(xAt(y)-.065),y,2.543],
      [s*(xAt(y)-.076),y,2.56],[s*.778,y,2.582] ]),s>0);
    if(!open) {
      const across=[.002,.079,.092,.385,.678,.691,.781];
      const high=[.527,.832,1.223,1.242,1.355,1.368,1.921,1.934,2.069];
      patch(high.map(y=>across.map(x=>{
        const inset=Math.min(x-.079,.691-x,y-1.355,1.934-y);
        const z=2.629-.029*(x/.78)**2-.041*((y-1.225)/.86)**2;
        return [x*s,y,z-Math.max(0,Math.min(1,inset/.013))*.012+(y===1.242?.006:0)];
      })),s<0);
    }
    for(const z of [-1.675,1.698])g.box(d,0x1d1e20,[s*.771,.551,z],[.124,.44,.856]);
  }
  g.box(d,0x232425,[0,.39,.147],[1.672,.3,4.938]);
  g.box(p,0x161818,[0,1.318,-.127],[1.692,1.462,.076]);
  if(!open)g.box(d,0x191d1e,[0,1.277,2.471],[1.587,1.551,.139]);
}

export function farGlass(g,glass,wind){
  const pane='coarse_glass';
  skin(g,pane,glass,line(5,t=>line(10,u=>wind(u*2-1,t))),true);
  for(const s of signs){
    const p=wind(s,0),q=wind(s,1);
    g.rail('coarse_rubber',0x262727,p,q,.047,.044);
    for(const y of [0,1]){
      const a=wind(s,y),b=wind(0,y);
      g.rail('coarse_rubber',0x1e2224,a,b,.034,.05);
    }
  }
}
