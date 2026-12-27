// An original short-bonnet city panel van. Feet at road height under the axle centre.
// node art/machines/van.mjs from the root. Positive Z is the back, left side faces traffic.
import { Builder, signs, orient, v, X, Y, Z } from './geometry.mjs';
import { skin, line, mix, enamel } from './coach.mjs';
import { Vector3, SphereGeometry } from 'three';
import { farBody, farGlass } from './vanFar.mjs';
import { leaf, lining, opening, boxes, packages, swung, rotation } from './loading.mjs';
import { wheels as runningGear } from './wheels.mjs';
import { trim as combineTrim } from './trim.mjs';
import { stamp } from './stamp.mjs';
import { traces } from './glazing.mjs';

let g;
const combined=new Builder();
const paint=0xb6c9ba, shadow=0x33433e, seam=0x171a1b, rubber=0x272727, dark=0x303639;
const zinc=0x9a9b96, buff=0xd4cdb9, orange=0xcf5f24, glass=0x182627;
const car='van_carPaint', p='van_plastic', r='van_rubber', a='van_aluminium', w='van_glass', lens='van_emitter';
const chrome='van_chrome';
const x0=3.05, axle=.816, hubs=[-1.675,1.698], radius=.349;
const profile=x=>-.09*(x/4.2)**2;
const tilt=Math.atan2(profile(x0+axle)-profile(x0-axle),2*axle);
const roll=orient(Z,tilt);
let seed=468569;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const patch=(...args)=>skin(g,...args);
function wire(name,col,points,rad,seg=7) {
  for(let i=1;i<points.length;i++) g.rod(name,col,points[i-1],points[i],rad,seg,rad,true);
}
function grime(pt,n,c) {
  const dirt=.54*Math.exp(-Math.max(0,pt.y-.31)*2.98);
  const spray=hubs.reduce((a,z)=>a+.65*Math.exp(-((pt.z-z-.41)**2)/.29)*dirt+
    .49*Math.exp(-((Math.hypot(pt.z-z,pt.y-.35)-.37)**2)/.046),0);
  c.multiplyScalar(Math.max(.21,1-dirt-spray*.65-(rand()-.5)*dirt*.24));
  c.b*=1-Math.min(.59,dirt*.57+spray*.49);
  c.g*=1-Math.min(.26,dirt*.24+spray*.19);
}
const xAt=y=>.961-.055*(y-1.19)**2-.132*Math.max(0,y-1.26);
const rim=(z)=>Math.max(.302,...hubs.map(c=>Math.abs(z-c)<.42?.35+Math.sqrt(.42*.42-(z-c)**2):0));
const flank=(s,y,z,extra=0)=>[s*(xAt(y)+extra),y,z];

function shell(open) {
  g.box(r,0x16181a,[0,.422,.04],[1.51,.321,4.99],null,.062);
  if(!open)g.box(p,shadow,[0,.823,.15],[1.764,.317,4.611],null,.097);
  g.box(p,0x1d1e1d,[0,1.304,-.13],[1.647,1.489,.06],null,.021);
  for(const s of signs) {
    const intervals=[[-2.554,-1.877],[-1.873,-.332],[-.328,1.051],[1.055,2.555]];
    for(let n=0;n<intervals.length;n++) {
      const [za,zb]=intervals[n];
      const zz=[za,za+.002,za+.005,zb-.005,zb-.002,zb,...line(14,t=>mix(za+.021,zb-.021,t))];
      for (const h of hubs) for(const z of line(30,t=>h+.42*Math.cos(t*Math.PI))) if(z>za+.02&&z<zb-.02) zz.push(z);
      zz.sort((a,b)=>a-b);
      const rows=[0,.012,.04,.1,.19,.25,.35,.5,.63,.75,.81,.867,.875,.895,.925,.98,.994,1];
      const top=z=>z< -1.85?mix(1.025,1.291,(z+2.554)/.704):1.291;
      const pressing=rows.map(t=>zz.map(z=>{
        // Keep the swage line level when a wheel opening lifts the sill below it.
        const y=t<=.75 ? mix(rim(z),top(z)-.239,t/.75) : top(z)-.239*(1-t)/.25;
        const turn=.07*Math.max(0,(Math.abs(z)-2.39)/.18)**2;
        const inset=(t===0||t===1?.005:t===.012||t===.994?.001:0)+(z===za||z===zb?.005:Math.min(z-za,zb-z)<.003?.0007:0);
        const crease=t===.875?.005:t===.895?-.004:t===.925?-.006:0;
        return flank(s,y,z,-turn-inset+crease);
      }));
      let vertex=0;
      patch(car,paint,pressing,s>0,(pt,no,col)=>{
        const i=vertex%zz.length, j=Math.floor(vertex++/zz.length);
        // Each vertical section across the crease has the same cross-section.
        // Triangle-area weights pick up the irregular wheel arch tessellation.
        if(pt.z> -1.849 && Math.min(pt.z-za,zb-pt.z)>.004 && j>1 && j<rows.length-1){
          const lower=pressing[j-1][i],upper=pressing[j+1][i];
          const dy=rows[j]<=.75 ? -.11*(pt.y-1.19)
            : s*(upper[0]-lower[0])/(upper[1]-lower[1]);
          const dz=-.14*Math.sign(pt.z)*Math.max(0,Math.abs(pt.z)-2.39)/(.18**2);
          no.set(s,-dy,-dz).normalize();
        }
        grime(pt,no,col);
      });
      if(n) {
        // A deep return behind each pair of doors.
        wire(r,seam,line(9,t=>flank(s,mix(rim(za),top(za),t),za-.002,-.014)),.011,6);
      }
      if(n>=2) {
        const u=[za,za+.002,za+.005,za+.055,za+.058,za+.063,za+.067,(za+zb)/2,zb-.067,zb-.063,zb-.058,zb-.055,zb-.005,zb-.002,zb];
        const levels=[1.29,1.293,1.302,1.341,1.344,1.349,1.353,1.491,1.683,1.887,1.936,1.94,1.945,1.948,2.011,2.032];
        patch(car,paint,levels.map(y=>u.map(z=>{
          const edge=Math.min(z-za,zb-z,y-1.286,2.003-y);
          const stamp=edge>.065?-.008:edge>.061?-.007:edge>.057?-.001:0;
          const turn=.062*Math.max(0,(Math.abs(z)-2.38)/.18)**2;
          return flank(s,y,z,stamp-turn-(z===za||z===zb?.005:Math.min(z-za,zb-z)<.003?.0007:0));
        })),s>0,grime);
        wire(r,seam,line(8,t=>flank(s,1.29+t*.73,za-.002,-.014)),.011,7);
      }
      if(n!==0) {
        g.box(r,rubber,flank(s,.827,(za+zb)*.5,.009),[.026,.084,zb-za-.012],null,.011);
        g.box(p,0x59605c,flank(s,.854,(za+zb)*.5,.023),[.004,.005,zb-za-.038]);
      }
    }
    // Side runner recessed in a rubber bed, latches and escutcheons.
    g.box(r,seam,flank(s,1.292,1.769,-.001),[.02,.045,1.392],null,.009);
    g.box(a,0x72817d,flank(s,1.301,1.764,.012),[.008,.009,1.363]);
    for (const z of [-.566,-.114]){
      g.box(r,shadow,flank(s,1.122,z,.004),[.022,.088,.237],null,.01);
      for(const d of signs)g.box(r,rubber,flank(s,1.123,z+d*.081,.029),[.044,.04,.029],null,.011);
      g.box(r,dark,flank(s,1.123,z,.049),[.028,.033,.203],null,.012);
      g.rod(a,zinc,flank(s,1.1,z+.096,.016),flank(s,1.1,z+.096,.021),.009,10);
    }
    g.box(r,0x2b2b27,[s*.9,.296,.018],[.078,.082,2.455],null,.019);
    // Wheel arch returns and separate rubber extensions.
    for(const h of hubs) {
      const arch=(rad,x)=>line(26,t=>{
        const angle=t*Math.PI;
        return [s*x,.35+Math.sin(angle)*rad,h-Math.cos(angle)*rad];
      });
      // Close the inner arch right up to the tyre. Mask the sill and the backs
      // of the box sections where their horizontal faces used to flash through.
      patch(p,0x0a0b0c,[arch(.348,.934),arch(.386,.937),arch(.424,.932)],s>0);
      for(const d of signs)g.box(p,0x101112,[s*.932,.315,h+d*.383],[.008,.084,.077]);
      patch(r,seam,[arch(.422,.702),arch(.422,.929),arch(.415,.958),arch(.431,.978),arch(.46,.957),arch(.464,.931)],s<0);
      // Black wheel-well lining closes the through view to the street on the far side.
      g.box(r,0x111315,[s*.697,.541,h],[.056,.552,.877],null,.021);
      // A dull felt liner at the inner face of the tyre. It masks the ends of the floor crossmembers.
      g.rod(r,0x0d0d0d,[s*.715,.549,h],[s*.777,.549,h],.262,28);
      for(const d of signs)g.box(r,0x151614,[s*.812,.341,h+.382*d],[.229,.149,.088]);
      g.box(r,0x2b2926,[s*.85,.296,h+.424],[.225,.34,.023],null,.009);
    }
  }
  // Roll over the cant rails into a pressed, slightly crowned roof.
  const cross=[[-.846,2.005],[-.834,2.069],[-.805,2.11],[-.75,2.139],[-.61,2.154],[0,2.173],
    [.61,2.154],[.75,2.139],[.805,2.11],[.834,2.069],[.846,2.005]];
  const flow=[[-1.144,-.055],[-1.084,-.012],[-.983,0],[.02,.018],[1.82,.013],[2.435,0],[2.52,-.015],[2.557,-.059]];
  patch(car,paint,flow.map(([z,dh])=>cross.map(([x,y])=>[x,y+dh,z])),true);
  // Fold both ends of the roof pressing back into the door and windscreen reveals.
  patch(car,paint,[cross.map(([x,y])=>[x,y-.059,2.557]),cross.map(([x,y])=>[x,y-.07,2.579]),
    cross.map(([x])=>[x,.013*(1-Math.abs(x))+2.031,2.572]),cross.map(([x])=>[x,1.987,2.545])],true);
  g.box(p,shadow,[0,2.038,2.474],[1.587,.066,.162],null,.019);
  g.box(p,0x313331,[0,2.051,-.607],[1.53,.045,1.028],null,.018);
  for(let j=-3;j<=3;j++) {
    const x=j*.19;
    g.box(car,paint,[x,2.18-.065*x*x,.812],[.037,.036,3.017],null,.017);
  }
  for(const s of signs)g.box(r,rubber,[s*.806,2.111,.767],[.023,.024,3.309],null,.008);
}
const wind=(u,t)=>[u*mix(.88,.794,t),mix(1.277,2.077,t)+.023*(1-u*u),
    mix(-1.881,-1.064,t)-.098*(1-u*u)-(.033+.024*(1-u*u*u*u))*Math.sin(Math.PI*t)];
const sidePane=(s,u,t)=>flank(s,mix(1.282,2.025,t),mix(mix(-1.841,-1.055,t),-.331,u),-.015-.018*(1-u)**2);
function cab() {
  patch(w,glass,line(8,t=>line(22,u=>wind(u*2-1,t))),true);
  traces(g,w,-1,wind,true);
  for(const t of [0,1]) wire(r,seam,line(18,u=>wind(u*2-1,t)),.027);
  for(const s of signs) {
    const side=(u,t)=>sidePane(s,u,t);
    patch(w,glass,line(5,t=>line(8,u=>side(u,t))),s>0);
    wire(r,rubber,line(6,t=>wind(s,t)),.038,8);
    wire(car,paint,line(6,t=>side(.004,t)),.052,9);
    for(const t of [0,1]) wire(r,rubber,line(6,u=>side(u,t)),.023);
    for(const u of [.23,1]) wire(r,seam,line(5,t=>side(u,t)),.021);
    wire(car,paint,line(5,t=>side(.96,t)),.039);
    g.box(r,rubber,[s*.908,1.31,-1.596],[.124,.177,.306],null,.055);
    g.rod(r,rubber,[s*.923,1.318,-1.574],[s*1.058,1.407,-1.541],.029,10);
    g.box(r,0x2b3331,[s*1.041,1.473,-1.541],[.157,.293,.133],orient(Y,-s*.156),.045);
    g.box(r,seam,[s*1.03,1.477,-1.478],[.133,.248,.018],orient(Y,-s*.156),.008);
    // Shallow convex reflector. The lower corners see the kerb, the upper ones pick up the cornice.
    patch(chrome,0xe6e9ea,line(9,t=>line(6,u=>{
      const x=(u-.5)*.122*(t===0||t===1?.887:1), y=(t-.5)*.232;
      return [s*1.031+x,1.477+y,-1.459+s*.159*x-.057*y-.91*x*x-.435*y*y];
    })));
    // Thick padded B pillar, sun visor, belt rail and top of the door card.
    g.rail(r,0x1f2424,flank(s,1.25,-.336,-.081),flank(s,2.03,-.348,-.074),.128,.119,.015);
    g.rail(r,0x171819,[s*.745,1.993,-1.059],[s*.746,1.993,-.294],.069,.064);
    g.box(r,0x262827,[s*.404,1.993,-1.199],[.551,.093,.043],orient(X,-.48),.016);
    g.box(r,0x1c2221,[s*.851,1.105,-1.064],[.149,.369,1.289],null,.04);
    g.box(p,0x2c302e,[s*.856,1.26,-1.066],[.167,.048,1.387],null,.018);
    g.box(r,0x222626,[s*.395,1.197,-.61],[.674,.711,.14],orient(X,.15),.064);
    const seat=orient(X,.148);
    g.box(p,0x353639,[s*.452,.847,-.761],[.528,.169,.58],null,.072);
    g.box(p,0x414342,[s*.452,1.245,-.654],[.574,.674,.196],seat,.055);
    for(const d of signs)g.rod(a,zinc,[s*.454+d*.089,1.497,-.619],[s*.454+d*.089,1.75,-.578],.009,6);
    g.box(p,0x474642,[s*.454,1.717,-.59],[.357,.234,.168],seat,.055);
    // Recessed upholstery, separate bolsters and a pale welt at the top.
    for(const d of signs) {
      g.box(p,0x303739,[s*.452+d*.222,1.263,-.721],[.107,.569,.128],seat,.05);
      g.rail(r,0x605f5b,[s*.454+d*.123,1.645,-.681],[s*.454+d*.123,1.797,-.658],.004,.01);
    }
    g.box(p,0x4c4b47,[s*.452,1.361,-.744],[.342,.319,.041],seat,.02);
    g.rail(r,rubber,[s*.773,1.803,-.362],[s*.631,.826,-.639],.054,.016);
    // Parked wipers, including the fine blade up against the glass.
    const blade=line(8,t=>{const q=wind(s*.433-.362+t*.77,.066+.044*t);q[2]-=.019;return q;});
    wire(r,0x1b1d1e,blade,.009,6);
    const pivot=wind(s*.433-.258,.014);
    g.rail(r,seam,[pivot[0],pivot[1]+.018,pivot[2]-.02],[blade[4][0],blade[4][1],blade[4][2]-.018],.017,.018);
  }
  g.box(r,0x262b2c,[0,1.14,-1.573],[1.751,.294,.648],null,.081);
  g.box(r,dark,[-.434,1.303,-1.454],[.442,.148,.363],null,.068);
  g.rod(r,rubber,[-.453,1.05,-1.46],[-.453,1.411,-1.212],.045,8);
  const steer=orient(X,-.53);
  g.ring(r,seam,[-.453,1.411,-1.212],.20,.022,steer,30,8);
  g.box(r,dark,[-.453,1.415,-1.209],[.353,.059,.052],steer,.021);
  g.rail(r,seam,[0,2.045,-1.185],[0,1.945,-1.219],.016,.012);
  g.box(p,shadow,[0,1.942,-1.189],[.239,.078,.032],null,.015);
  // Short, rolled bonnet with a raised shoulder on each wing.
  const hood=(u,t)=>[u*mix(.884,.926,t),mix(1.016,1.301,t)+.038*(1-u*u)+.021*Math.sin(Math.PI*t),
    mix(-2.546,-1.869,t)-mix(.055,.092,t)*(1-u*u)];
  patch(car,paint,line(6,t=>line(24,u=>hood(u*2-1,t))),true);
  for(const s of signs) {
    wire(r,shadow,line(6,t=>hood(s*.775,t)),.005,5);
    // Return the wing stamping to the wheel panel. Each end overlaps the turned lip by 4 mm.
    const wing=line(10,t=>{
      const [x,y,z]=hood(s,t);
      const ty=1.025+.266*(z+2.554)/.704;
      const tx=xAt(ty)-.07*Math.max(0,(Math.abs(z)-2.39)/.18)**2;
      return [[x-s*.004,y-.001,z],[x+s*.001,y,z],
        [s*mix(Math.abs(x),tx,.68),mix(y,ty,.52)+.003,z],[tx*s,ty-.006,z],[s*(tx-.013),ty-.054,z]];
    });
    patch(car,paint,wing,s>0);
    g.box(r,dark,[s*.89,1.238,-1.855],[.107,.115,.151],null,.023);
    g.box(p,0x232725,[s*.826,1.058,-2.09],[.14,.196,.455],orient(X,-.32),.026);
  }
  g.box(p,dark,[0,1.267,-1.883],[1.75,.098,.168],null,.041);
  g.box(p,0x202222,[0,1.248,-1.787],[1.68,.067,.189],null,.033);
  g.box(car,paint,[0,.744,-2.487],[1.835,.601,.222],null,.039);
  g.box(r,0x191d20,[0,.823,-2.603],[1.032,.348,.046],null,.022);
  for(let j=0;j<6;j++)g.box(p,0x495254,[0,.696+j*.052,-2.628],[.973,.02,.018],null,.009);
  g.box(r,0x252b2b,[0,.416,-2.496],[1.885,.387,.384],null,.068);
  g.box(r,0x121616,[0,.396,-2.681],[1.147,.164,.017],null,.008);
  for(let i=-8;i<=8;i++)g.box(p,dark,[i*.061,.394,-2.69],[.021,.164,.009]);
  for(const s of signs) {
    // Recessed twin lamps with separate stamped reflector bowls, bulbs and brows.
    g.box(r,seam,[s*.689,.817,-2.584],[.372,.288,.094],null,.014);
    for(const i of [-1,1]) {
      const x=s*(.686+i*.081);
      // An inward-facing spun parabola, cut into flutes around its rim.
      patch(chrome,0xf5f3ec,[.016,.035,.054,.074].map(r=>line(18,(t,j)=>{
        const u=t*2*Math.PI;
        return [x+Math.cos(u)*r,.83+Math.sin(u)*r,-2.633-3.48*r*r+(j%2)*.0018];
      })));
      g.box(chrome,0xe0e3df,[x,.889,-2.654],[.115,.006,.005],orient(X,.365));
      g.ring(chrome,zinc,[x,.83,-2.647],.071,.005,null,18,5);
      g.rod(p,0xe4d5ad,[x,.83,-2.628],[x,.83,-2.642],.021,8);
    }
    patch(w,glass,line(4,t=>line(8,k=>[s*.69+(k-.5)*.339,.812+(t-.5)*.234,-2.659+.011*(k-.5)**2])),true);
    for(let i=-7;i<=7;i++)g.box(a,0x9c9d99,[s*.691+i*.021,.824,-2.651],[.0019,.18,.001]);
    g.box(p,0xdd8d29,[s*.868,.806,-2.633],[.028,.188,.023],null,.008);
    g.box(r,seam,[s*.737,.399,-2.674],[.209,.11,.016],null,.007);
    g.box(a,zinc,[s*.737,.395,-2.685],[.136,.052,.011],null,.005);
  }
}

function rear(open){
  if(open)boxes(g,false);
  else g.box(r,seam,[0,1.269,2.455],[1.488,1.661,.161],null,.079);
  g.box(r,dark,[0,.362,2.539],[1.917,.308,.309],null,.07);
  g.box(r,0x171e1e,[0,.504,2.625],[1.533,.035,.136],null,.012);
  for(let i=-30;i<=30;i++)g.box(r,0x353731,[i*.0234,.524,2.626],[.011,.007,.113]);
  for(const s of signs){
    leaf(g,s,open,()=>{
      // Two pressed rear doors. Dish and double crease come from one skin, with a standing seam.
      const span=[.002,.004,.007,.058,.078,.082,.089,.094,.32,.552,.625,.676,.681,.688,.692,.754,.776,.779,.781];
      const high=[.527,.535,.564,.612,.672,.704,.721,.756,.85,1.066,1.117,1.16,1.203,1.228,1.242,1.283,
        1.354,1.358,1.365,1.37,1.694,1.863,1.919,1.924,1.931,1.935,1.981,2.037,2.057,2.069];
      patch(car,paint,high.map(y=>span.map(x=>{
        const edge=Math.min(x-.002,.781-x,y-.527,2.069-y);
        const inset=Math.min(x-.079,.691-x,y-1.355,1.934-y);
        const base=2.629-.029*(x/.78)**2-.041*((y-1.225)/.86)**2;
        const belt=y===1.242?.006:y===1.228?-.006:0;
        return [s*x,y,base-Math.max(0,.005-edge)-Math.max(0,Math.min(1,inset/.013))*.012+belt];
      })),s<0,grime);
      if(open)lining(g,s,false);
    });
    // Long vertical rubber reveal between the side pressing and the tail lamp stack.
    g.box(r,dark,[s*.796,1.321,2.558],[.029,1.512,.041],null,.016);
    g.box(r,seam,[s*.793,1.287,2.533],[.088,1.566,.071],null,.034);
    // Taper the metal beneath the hinge with the flank. A constant-width
    // pillar broke through the recessed upper stamping on the old skin.
    patch(car,paint,line(12,t=>{
      const y=.514+1.516*t;
      return line(6,u=>[s*mix(xAt(y)-.062,.782,1-Math.cos(u*Math.PI/2)),
        y,2.532+.045*Math.sin(u*Math.PI/2)]);
    }),s>0);
    for(const y of [.742,1.787]){
      g.box(a,0x606663,[s*.78,y,2.61],[.147,.068,.047],null,.012);
      g.rod(a,zinc,[s*.792,y-.051,2.644],[s*.792,y+.051,2.644],.024,11);
      for(const dx of [-.044,.044])g.rod(a,shadow,[s*.78+dx,y,2.627],[s*.78+dx,y,2.638],.009,6);
    }
    // Recessed fluted lenses. Unlit filler panels and a reversing light have their own reflectors.
    g.box(r,seam,[s*.845,1.185,2.564],[.135,.685,.071],null,.032);
    for (const [y,h,col,on] of [[.959,.15,0x7f2421,true],[1.089,.079,0xaeb3a8,false],[1.226,.163,0x8c1911,true],[1.399,.137,0xc45518,false]]){
      g.box(p,col,[s*.845,y,2.591],[.111,h,.024],null,.01);
      g.rod(a,buff,[s*.845,y,2.603],[s*.845,y,2.612],.018,12,.043,true);
      if(on){
        // Light diffused through square prisms. Raised seams in the face
        // interrupt the radial falloff long before the edge of the lens.
        patch(lens,0xffffff,line(12,(t,j)=>line(9,(u,i)=>[s*.845+.098*(u-.5),y+h*.905*(t-.5),
          2.612+.0011*((i+j)%2)])),false,(pt,n,c)=>{
          const x=(pt.x-s*.845)/.038, z=(pt.y-y)/.049;
          const diffuse=.067+.968*Math.exp(-.96*x*x-.82*z*z);
          c.multiplyScalar(diffuse*(.76+.27*rand()));
        });
      } else g.rod(chrome,buff,[s*.845,y,2.605],[s*.845,y,2.611],.027,18,.039);
      patch(w,glass,line(2,t=>line(11,(u,i)=>[s*.845+.104*(u-.5),y+h*.96*(t-.5),2.616+(i%2)*.00042])));
      for(let i=-5;i<=5;i++)g.box(p,col,[s*.845+i*.009,y,2.618],[.0013,h*.92,.0018]);
      for(let i=-5;i<=5;i++)g.box(p,col,[s*.845,y+i*h*.082,2.619],[.097,.0011,.0014]);
    }
    g.box(p,0xac2918,[s*.827,.351,2.691],[.17,.053,.008],null,.004);
  }
  if(!open)g.box(r,seam,[0,1.286,2.576],[.047,1.549,.051]);
  leaf(g,-1,open,()=>{
    g.box(r,0x1d2223,[-.176,1.093,2.623],[.282,.121,.044],null,.019);
    g.box(r,0x444846,[-.181,1.112,2.656],[.208,.035,.032],null,.015);
    g.rod(a,zinc,[-.084,1.06,2.638],[-.084,1.06,2.652],.014,10);
  });
  g.box(r,dark,[0,2.083,2.558],[.495,.063,.035],null,.016);
  g.box(p,0x862520,[0,2.086,2.579],[.469,.037,.01],null,.004);
  g.rod(a,dark,[-.699,.194,2.297],[-.699,.163,2.695],.045,12,.045,true);
  g.rod(r,seam,[-.699,.167,2.621],[-.699,.163,2.692],.039,12);
}
function wheels(open) {
  runningGear(g,{name:'van',rad:radius,axle,hubs,open},r,a);
}

function coarse(g,bake,open=false) {
  const patch=(...args)=>skin(g,...args);
  const c='coarse_carPaint', d='coarse_plastic', tyre='coarse_rubber', pane='coarse_glass', marker='coarse_emitter';
  if(!bake)farBody(g,paint,xAt,rim,open);
  if(open)opening(g,bake);
  else if(bake)g.box(c,paint,[0,1.244,1.127],[1.845,1.782,2.946],null,.082);
  g.box(c,paint,[0,.809,-1.414],[1.854,.906,2.296],null,.083);
  if(bake)g.box(c,paint,[0,2.059,-.727],[1.669,.19,.966],null,.084);
  if(!bake)farGlass(g,glass,wind);
  else g.box(pane,glass,[0,1.651,-1.536],[1.708,.04,1.169],orient(X,-.799));
  g.box(tyre,rubber,[0,.387,-2.556],[1.895,.325,.238]);
  g.box(tyre,rubber,[0,.387,2.562],[1.895,.325,.24]);
  g.box(d,dark,[0,.837,-2.581],[1.017,.35,.063]);
  g.box(d,0x171819,[0,1.655,-.279],[1.612,.808,.05]);
  g.box(d,0x181b1b,[0,1.913,-1.221],[.231,.091,.068]);
  for(const side of signs){
    g.box(d,0x414443,[side*.452,1.251,-.657],[.573,.663,.151],orient(X,.151));
    g.box(d,0x464542,[side*.454,1.71,-.594],[.354,.222,.147],orient(X,.151),.049);
  }
  if(bake&&!open)g.box(d,dark,[0,1.304,2.603],[.028,1.576,.019]);
  if(bake&&!open)g.box(d,shadow,[-.175,1.067,2.614],[.223,.095,.035]);
  if(!bake) {
    // Keep the same pressed reveals, door split, catches and registration
    // card in the distant model. The upper two recesses are painted steel.
    for(const s of signs){
      const x=s<0?0:.376,y=s<0?.522:.864,z=s<0?-2.711:2.643;
      leaf(g,1,open&&s===1,()=>{
        g.box(d,seam,[x,y,z-.011*s],[.356,.183,.016]);
        g.box(d,0xdbd6c3,[x,y,z],[.333,.159,.009]);
        stamp(g,d,x,y,z+s*.006,s);
      });
      for(const y of [.742,1.787])g.box('coarse_aluminium',0x666866,[s*.785,y,2.622],[.141,.079,.037]);
      leaf(g,s,open,()=>g.box(d,shadow,[s*.389,1.35,2.615],[.646,.023,.016]));
      g.box(d,0x18191a,[s*.789,1.293,2.606],[.025,1.481,.012]);
    }
    if(!open)g.box(d,0x141818,[0,1.303,2.637],[.03,1.516,.014]);
    g.box(d,0x862520,[0,2.086,2.604],[.469,.037,.012]);
    leaf(g,-1,open,()=>g.box(d,0x191c1c,[-.176,1.093,2.641],[.266,.113,.031]));
  }
  for(const s of signs) {
    if(bake)g.box(c,paint,[s*.88,1.124,2.476],[.113,1.341,.212]);
    g.box('coarse_aluminium',zinc,[s*.713,.83,-2.594],[.337,.257,.063]);
    if(bake)g.box(d,dark,[s*1.019,1.49,-1.545],[.175,.236,.147]);
    else{
      g.rod(d,rubber,[s*.906,1.313,-1.574],[s*1.058,1.407,-1.541],.028,6);
      g.box(d,0x2b3331,[s*1.041,1.473,-1.541],[.157,.293,.133],orient(Y,-s*.156),.045);
      patch('coarse_aluminium',0x74949d,line(3,t=>line(2,u=>{
        const x=(u-.5)*.122*(t===0||t===1?.887:1),y=(t-.5)*.232;
        return [s*1.031+x,1.477+y,-1.459+s*.159*x-.057*y-.91*x*x-.435*y*y];
      })));
    }
    g.box(tyre,rubber,[s*.944,.81,.322],[.03,.086,4.262]);
    g.box(d,0x6e291b,[s*.862,1.21,2.6],[.127,.611,.039]);
    for(const y of [.96,1.232])g.box(marker,bake?0xff2a1a:0x87251b,[s*.862,y,2.624],[.099,.102,.012]);
    if(!bake){
      patch(pane,glass,line(4,t=>line(5,u=>sidePane(s,u,t))),s>0);
      for(const u of [.23,1])g.rail(d,seam,sidePane(s,u,0),sidePane(s,u,1),.041,.034);
      for(const t of [0,1])g.rail(d,rubber,sidePane(s,0,t),sidePane(s,1,t),.043,.032);
    }
    g.rail(c,paint,[s*.918,1.24,-1.929],[s*.822,2.04,-1.085],.084,.09);
    g.box(c,paint,[s*.887,1.681,-.329],[.093,.822,.107]);
    for(const z of hubs) {
      g.rod(tyre,rubber,[s*.692,.34,z],[s*.967,.34,z],.34,14);
      g.rod('coarse_aluminium',0x838384,[s*.966,.34,z],[s*.975,.34,z],.185,12);
    }
  }
}

function rain(open) {
  // Sparse heavy drops on damp paint and windows. Fine relief belongs to the shared material.
  const bead=new SphereGeometry(1,5,3);
  for(let i=0;i<(open?42:88);i++) {
    const s=i%2?1:-1;
    const y=1.355+rand()*.47,z=-1.35+rand()*.804;
    const rad=.0016+.0036*rand()**3;
    const vertical=.93+rand()**4*2.13;
    g.add(w,bead,0xcbdbdc,flank(s,y,z,-.018),null,pt=>{
      pt.x*=rad*.72;pt.y*=rad*vertical;pt.z*=rad;
      pt.x-=s*.157*pt.y;
    });
  }
}

function trim(open) {
  // Recessed filler and pressed circular lid on the street side.
  const cap=dx=>flank(-1,.636,1.189,dx);
  g.rod(r,seam,cap(-.006),cap(.003),.089,32);
  g.rod(car,paint,cap(.003),cap(.0045),.085,32,.084);
  g.box(r,dark,flank(-1,.637,1.26,.006),[.004,.035,.011],null,.001);
  for(const s of signs) {
    leaf(g,1,open&&s===1,()=>{
      // Painted face on four black rubber spacers.
      const x=s<0?0:.376, y=s<0?.522:.864, z=s<0?-2.695:2.627;
      g.box(r,seam,[x,y,z],[.354,.184,.022],null,.006);
      g.box(p,0xb3ab91,[x,y,z+s*.013],[.337,.167,.006],null,.002);
      g.box(p,0xdbd6c3,[x,y,z+s*.016],[.326,.156,.004],null,.001);
      stamp(g,r,x,y,z+s*.0196,s);
      for(const d of signs){
        g.box(a,0xc8c5b6,[x,y+.073*d,z+s*.018],[.307,.003,.004]);
        g.box(a,0xc8c5b6,[x+.155*d,y,z+s*.018],[.003,.145,.004]);
      }
      for(const d of signs)for(const j of signs){
        g.rod(a,0x645f57,[x+d*.113,y+j*.061,z+s*.018],[x+d*.113,y+j*.061,z+s*.021],.005,6);
      }
    });
    // The transfer follows the pressed recess, and reads from the pavement on either side.
    patch('van_paper',0xffffff,line(7,t=>line(12,u=>flank(s,1.463+t*.338,.337-s*(u-.5)*1.08,-.005))),
      s>0);
  }
  // Flecks of road salt behind the wheels, at most a millimetre proud of the stamping.
  for(let i=0;i<(open?472:1495);i++){
    const s=i%2?1:-1,h=hubs[i>>1&1], z=rand()<.77?h+.42+rand()**1.84*.67:-2.32+rand()*4.64;
    const y=.305+rand()**2.32*.491;
    if(y<rim(z)+.013||z>2.38||Math.hypot(y-.35,z-h)<.471)continue;
    const rad=.00074+rand()**4*.00391,dy=rad*(.69+rand()*.94),off=.00165+rand()*.00043;
    patch(p,rand()<.74?0x736550:0x877e70,[
      [flank(s,y-dy,z-rad,off),flank(s,y-dy*.53,z+rad*.82,off)],
      [flank(s,y+dy*.75,z-rad*.45,off),flank(s,y+dy,z+rad*.51,off)]],s>0);
  }
}

async function assemble(open) {
  g=new Builder();
  seed=468569;
  shell(open);cab();rear(open);wheels(open);rain(open);trim(open);coarse(g,false,open);
  const occluder=new Builder(), blocker=new Builder();
  coarse(occluder,true,open);
  const local=new Vector3();
  for (const [name,rec] of [...g.records,...occluder.records]) {
    if((name.endsWith('_carPaint')||name.endsWith('_glass'))&&occluder.records.get(name)!==rec) enamel(rec);
    for(let i=0;i<rec.xyz.length;i+=3) {
      local.fromArray(rec.xyz,i).applyQuaternion(roll).toArray(rec.xyz,i);
      local.fromArray(rec.n,i).applyQuaternion(roll).toArray(rec.n,i);
    }
    if(occluder.records.get(name)===rec&&name!=='coarse_glass'&&name!=='coarse_emitter')blocker.records.set(name,rec);
  }
  combineTrim(g,'van');
  for(const [key,r] of g.records){
    const name=open?key.replace('van_','delivery_').replace('coarse_','deliveryFar_'):key;
    combined.records.set(name,r);
  }
  await blocker.save('art/machines/'+(open?'delivery':'panelVan')+'.glb',{plain:true});
  if(!open) {
    for(const rec of blocker.records.values())for(const data of [rec.xyz,rec.n])for(let i=0;i<data.length;i+=3)
      local.fromArray(data,i).applyQuaternion(flip).toArray(data,i);
    await blocker.save('art/machines/panelVanLeft.glb',{plain:true});
  }
}
const box=(centre,b,surface='steel',pitch=0)=>({kind:'box',part:0,a:v(centre).applyQuaternion(roll).toArray(),b,
  turn:roll.clone().multiply(orient(X,pitch)).toArray(),radius:0,surface});
const bounds=[
  box([0,1.153,1.124],[.937,.866,1.475]),box([0,2.028,.73],[.806,.139,1.812]),
  box([0,.723,-1.423],[.935,.441,1.203]),box([0,1.586,-.728],[.854,.493,.476]),
  box([0,1.439,-1.45],[.864,.276,.313],'glass'),
  box([0,1.661,-1.497],[.885,.563,.082],'glass',.798),
  box([0,1.151,-2.218],[.9,.062,.382],'steel',-.372),
  box([-.699,.18,2.488],[.023,.026,.187]),
  box([-.176,1.093,2.631],[.115,.041,.018]),
  box([.376,.864,2.625],[.148,.065,.012]),box([0,.522,-2.692],[.164,.075,.009]),
  box([0,.936,.096],[.946,.163,2.442]),
  box([0,1.183,.216],[.946,.105,2.344]),
  box([0,2.043,2.493],[.358,.042,.071]),
  ...signs.flatMap(s=>[
    box([s*1.035,1.474,-1.54],[.061,.12,.053],'steel'),
    box([0,.397,s*2.536],[.936,.159,.14],'rubber'),
    {...box([s*.814,1.659,.642],[.076,.381,1.874]),turn:roll.clone().multiply(orient(Z,s*.17)).toArray()},
    ...[.742,1.787].map(y=>box([s*.782,y,2.613],[.054,.031,.034])),
    box([s*.91,.748,2.419],[.026,.063,.121]),
    box([s*.89,1.441,-1.513],[.043,.169,.222],'glass'),
    box([s*.885,1.207,2.54],[.029,.363,.054]),
    box([s*.986,1.371,-1.586],[.052,.049,.043],'rubber'),
    box([s*.962,1.127,-.333],[.026,.031,.309],'rubber'),
    ...hubs.flatMap(z=>[
      box([s*.906,.59,z],[.045,.155,.435]),
      box([s*axle,.341,z],[.104,.316,.253],'rubber'),
      box([s*axle,.341,z],[.099,.154,.318],'rubber'),
      box([s*.902,.403,z-.431],[.044,.061,.015]),
      box([s*.852,.296,z+.424],[.092,.148,.003],'rubber'),
    ]),
  ]),
];
const flip=orient(Z,-2*tilt);
const left=bounds.map(s=>({...s,a:v(s.a).applyQuaternion(flip).toArray(),
  turn:flip.clone().multiply(roll.clone().fromArray(s.turn)).toArray()}));
// Leave the load space open to the probe bake, camera and loose objects.
// Replace the broad shell and the two shut-door fittings.
const delivery=bounds.filter((_,i)=>![0,8,9,11,12].includes(i));
delivery.push(box([0,.439,1.124],[.937,.151,1.475]),box([0,1.223,-.228],[.904,.805,.122]));
for(const [x,y,z,w,h,d] of packages)delivery.push(box([x,y+h/2,z],[w/2-.016,h/2-.016,d/2-.016]));
for(const s of signs) {
  delivery.push(box([s*.776,.698,1.698],[.095,.091,.454]),box([s*.842,1.236,1.124],[.097,.787,1.475]),
    box([s*.89,.936,.096],[.056,.163,2.442]),box([s*.89,1.183,.216],[.056,.105,2.344]));
  const centre=swung(v([s*.391,1.298,2.569]),s);
  delivery.push({...box(centre.toArray(),[.378,.751,.064]),turn:roll.clone().multiply(rotation(s)).toArray()});
}
export const vanShapes={panelVan:bounds,panelVanLeft:left,delivery};
await assemble(false);
await assemble(true);
await combined.save('public/machines/panelVan.glb');
