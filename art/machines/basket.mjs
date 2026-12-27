// Telescoping aluminium stages clothed in a tied, weatherproof blue windbreak.
// A steel yoke at each end transmits the load to the traction hoists.
import { signs } from './geometry.mjs';
import { netting, equipment } from './deck.mjs';
import { marker, spill } from './marker.mjs';

const dark=0x222729, iron=0x474f50, zinc=0x9e9d92, amber=0xdf8124;
const b='basket_steel',f='basket_emitter';

// A continuous run of tape below the net and four low clearance lamps.
// From a distance this reads as one straight deck, distinct from the
// shipping cases with their two high and two low corner markers.
export function toeBoard(g,metal,lamp,far){
  const centres=[];
  for(const d of signs)for(const s of signs){
    for(let j=0;j<5;j++){
      g.box(metal,0xeee8d6,[s*(.247+.424*j),-.542,d*.502],[.302,.096,.015],null,0,
        (p,_n,c)=>{p.x+=s*p.y*.89;if(!far)c.multiplyScalar(1-.04*((j*3+s*d+1)%4));});
    }
    for(const x of [.992,2.331]){
      const at=[s*x,-.637,d*(far?.513:.5155)];
      if(!far)g.box(metal,dark,[s*x,-.637,d*.492],[.304,.085,.026],null,.004);
      marker(g,metal,lamp,at,.246,.046,far,s<0&&x>2);
      centres.push(at);
    }
  }
  if(!far)spill(g,metal,centres,.188,.057);
}
export function cradle(g) {
  // The aluminium deck is made from hollow sections. Rubber nosing at both ends.
  g.box(b,0x323a3b,[0,-.606,0],[5.198,.184,.991],null,.012);
  for(let i=-4;i<=4;i++)g.box(b,0x787d77,[0,-.694,i*.104],[5.117,.012,.093]);
  for(const s of signs){
    const x=s*2.357;
    g.box(b,iron,[s*2.504,.009,0],[.181,1.377,.955],null,.011);
    g.box(b,0x646866,[s*2.592,.03,0],[.016,1.281,.887],null,.005);
    for(const z of [-.36,.36]){
      g.box(b,zinc,[s*2.584,.034,z],[.036,1.271,.051],null,.003);
      for(let k=0;k<6;k++)g.rod(b,dark,[s*2.593,k*.236-.574,z],[s*2.608,k*.236-.574,z],.014,6);
    }
    g.box(b,amber,[x,.393,0],[.384,.553,.676],null,.031);
    g.box(b,0x7e461e,[x,.472,0],[.404,.084,.692],null,.008);
    // Cast hanging clevis and two rollers carrying the wire through the upper guide.
    g.box(b,iron,[x,.659,0],[.217,.077,.224],null,.009);
    for(const j of signs){
      g.rod(b,0x777f7c,[x+.054*j,.641,-.108],[x+.054*j,.641,.108],.039,10);
    }
    g.rod(b,zinc,[x,.658,0],[x,.706,0],.047,12);
    for(const d of signs){
      g.rod(b,dark,[x,.393,d*.32],[x,.393,d*.38],.174,22);
      g.rod(b,0x68706c,[x,.393,d*.364],[x,.393,d*.399],.152,22);
      g.ring(b,zinc,[x,.393,d*.407],.135,.008,null,18,5);
      g.rod(b,0x2a3435,[x,.393,d*.39],[x,.393,d*.417],.058,12);
      for(let j=0;j<6;j++) {
        const phi=Math.PI*j/3;
        const xx=x+.113*Math.cos(phi),y=.393+.113*Math.sin(phi);
        g.rod(b,iron,[xx,y,d*.39],[xx,y,d*.413],.013,6);
      }
      for(let j=0;j<6;j++)g.box(b,dark,[x,.251-j*.024,d*.344],[.214,.012,.014]);
    }
  }
  for(const d of signs){
    const front=.47*d;
    for(let i=0;i<6;i++)netting(g,i,d);
    for(let i=-3;i<=3;i++) {
      const x=.72*i;
      g.box(b,zinc,[x,.034,front],[.041,1.25,.054],null,.002);
      g.box(b,0x50595a,[x,-.399,d*.473],[.06,.194,.065],null,.004);
      for(let k=0;k<4;k++){
        const y=-.293+.276*k;
        g.box(b,0x131c21,[x,y,d*.488],[.057,.017,.034]);
        g.rod(b,0x777873,[x,y,d*.495],[x,y,d*.507],.007,6);
      }
    }
    // Toe board, upper handrail and telescoping rail joins.
    for(const y of [-.643,-.464,.067,.659]){
      g.box(b,y<-.6?amber:zinc,[0,y,front],[5.178,.064,.052],null,.008);
      g.box(b,iron,[0,y-.022,d*.496],[5.137,.009,.007]);
      for(const x of [-.757,.692]){
        g.box(b,iron,[x,y,front],[.148,.075,.064],null,.004);
        for(const s of signs)g.rod(b,zinc,[x+.05*s,y,d*.498],[x+.05*s,y,d*.511],.009,6);
      }
    }
    for(const s of signs){
      g.rail(b,0x8e948c,[.011*s,-.431,d*.471],[s*2.122,.633,d*.471],.04,.034,.005);
    }
  }
  equipment(g);
  toeBoard(g,b,f,false);
}
