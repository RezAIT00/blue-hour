import {CatmullRomCurve3,Vector3} from 'three';
import {pi,tau,both,steel,zinc,black,pewter,white,red,bronze,brass,tape,carton,straw,cream,tar,pine,cedar,leaf,peel,ink} from './detail.mjs';

// Loose slatted bushel with pegged corners. Three upper slats bow in slightly.
function bushel(m) {
  const {rod,box,fine,rand}=m;
  if(!fine) {
    box(pine,[0,.116,0],[.544,.236,.382]);
    for(const s of both) box(cedar,[0,.109,s*.192],[.525,.029,.003]);
    return;
  }
  for(let i=0;i<5;i++)box(pine,[0,.011,.076*(i-2)],[.516,.013,.072],.002);
  for(const s of both) {
    for(const a of both)box(cedar,[s*.237,.118,a*.156],[.036,.24,.043],.004);
    for(let j=0;j<3;j++) {
      const y=.038+j*.084,col=[5,[0xce9d61,0xb27e43,0xd5a873][Math.floor(rand()*3)]];
      box(col,[0,y,s*.184],[.543,.068,.012],.0023,[0,0,.009*rand()]);
      if(j<2)box(pine,[s*.263,y,0],[.011,.068,.354],.002);
      for(const a of both) {
        for(const h of [-.017,.019]) {
          rod(pewter,[.237*a,y+h,.189*s],[.237*a,y+h,.192*s],.0036,7);
          rod(zinc,[s*.267,y+h,.158*a],[s*.27,y+h,.158*a],.0036,7);
        }
      }
    }
    for(const a of both)box(pine,[s*.263,.191,a*.125],[.011,.051,.109],.0033);
    box(pine,[s*.263,.23,0],[.011,.026,.355],.0038);
  }
  // Paper price pocket and two staples.
  box(cream,[-.104,.199,.193],[.173,.061,.002],.0008,[0,0,-.05]);
  for(const x of [-.171,-.041])box(zinc,[x,.212,.195],[.012,.0015,.002]);
  for(let i=0;i<4;i++)box(cedar,[-.117,.187+i*.006,.195],[.088-.016*rand(),.001,.0007]);
  for(const r of [.009,.012])m.hoop(red,[-.056,.193,.195],r,.0009,[0,0,0],11,4);
}
export function oranges(m) {
  const {box,ball,rod,rand,sheet,fine}=m;
  bushel(m);
  box(carton,[0,.105,0],[.442,.164,.296],.005);
  const fruit=[[11,0xd95817],[11,0xfc7516],peel,[11,0xe66b16],[11,0xe88212]];
  for(let layer=0;layer<2;layer++) {
    for(let j=0;j<4-layer;j++)for(let i=0;i<6-layer;i++) {
      if(layer && ((i===0&&j===0)||(i===4&&j===2)))continue;
      const x=(i-(5-layer)*.5)*.078+.006*rand(),z=(j-(3-layer)*.5)*.079+.006*rand();
      const y=.201+.048*layer+.006*rand(),r=.0372+.0042*rand(),a=rand()*6;
      const color=fruit[Math.floor(rand()*5)];
      if(!fine){
        ball(color,[x,y,z],[r,r,r],5,3);
        continue;
      }
      m.group([x,y,z],[-.73+rand()*2.75,a,rand()*1.21-.45],()=>{
        ball(color,[0,0,0],[r,r*.941,r],14,9);
        ball([12,0x596225],[0,.933*r,0],[.006,.0016,.006],7,4);
        rod([5,0x62511e],[0,.931*r,0],[.001,1.042*r,0],.0016,5);
        if((i*3+j+layer)%5===0)sheet(leaf,7,2,(u,v)=>[u*.062,r+Math.sin(u*pi)*.009-Math.abs(v-.5)*.006-u*.009,
          (v-.5)*(.001+.026*Math.sin(pi*u))],true,[.063,.029]);
      });
    }
  }
}
export function empties(m) {
  bushel(m);
  m.group([.032,.24,-.009],[0,-.14,0],()=>bushel(m));
}

// 590 mm curb board. Bent bracket at each side, linked check chain and a
// piano hinge. The two sides pivot around the same pin at head height.
export function board(m) {
  const {rod,box,hoop,group,fine}=m;
  // The fifth field turns this strip up the stile. Wear follows the
  // corner arris, where the paint first rubs away on opening the feet.
  const wear=(x,y,z)=>{
    const offset=Math.abs(Math.abs(x)-.271);
    const edge=Math.max(0,1-Math.abs(.024-offset)*226);
    const corner=Math.max(0,1-Math.abs(1.068-y)*9);
    return 1+edge*(.23+corner*.39)*(.51+.42*Math.cos(y*98+x*17))+.113*corner;
  };
  const oak=[14,0xb27f55,1,[8,46,496,66,true],wear],
    rail=[14,0xb17d53,1,[102,46,397,66]],
    beading=[14,0x805836,1,[119,53,358,46,true]];
  for(const s of both) {
    group([0,1.042,0],[0,s===1?0:pi,0],()=>{
      group([0,0,.017],[-.285,0,0],()=>{
        for(const j of both){
          box(oak,[j*.271,-.525,0],[.048,1.105,.03],.005);
          if(fine) {
            // A broad rubber shoe sits flat across the two per cent fall.
            box(black,[j*.271,-1.067,-.003],[.053,.054,.041],.003,[.285,0,0]);
            for(const y of [-.103,-.807])rod(brass,[j*.271,y,.014],[j*.271,y,.018],.0042,8);
            box(beading,[j*.246,-.428,.015],[.009,.691,.006],.002);
          }
        }
        for(const y of [-.059,-.798])box(rail,[0,y,0],[.496,.061,.03],.004);
        // Only the face spans the chalk tile, concealed back and edges are wood.
        box(black,[0,-.429,-.006],[.498,.685,.015],.003);
        m.sheet(ink,1,1,(u,v)=>[(u-.5)*.494,-.769+.682*v,.006]);
        if(fine) {
          box(rail,[0,-.823,.021],[.525,.022,.047],.003);
          rod(white,[-.187,-.804,.031],[-.103,-.804,.031],.006,8);
          for(const x of [-.185,.185]) {
            box(steel,[x,-.016,.017],[.072,.069,.006],.001);
            for(const j of both)rod(pewter,[x+.023*j,-.032,.02],[x+.023*j,-.032,.023],.0045,7);
          }
        }
      });
    });
    if(fine) {
      rod(pewter,[s*.132,1.056,0],[s*.222,1.056,0],.013,10);
      for(let j=0;j<3;j++)rod(brass,[s*(.135+j*.03),1.056,0],[s*(.151+j*.03),1.056,0],.014,12);
      const h=t=>.452-.087*Math.sin(t*pi);
      // Space centres by arc length. Turn each oval around its long axis
      // so that its neighbour actually passes through the loop.
      const line=new CatmullRomCurve3(Array.from({length:31},(_,j)=>
        new Vector3(s*.302,h(j/30),(j/30-.5)*.382)));
      const steps=23, half=.5*line.getLength()/steps+.00182;
      for(let i=0;i<=steps;i++) {
        const centre=line.getPointAt(i/steps),slope=line.getTangentAt(i/steps);
        const lean=Math.atan2(slope.y,slope.z),tilt=(i%2)*pi/2+.057*Math.sin(i*.69);
        const points=Array.from({length:12},(_,j)=>{
          const a=tau*j/12,w=.00544*Math.sin(a),length=half*Math.cos(a);
          return [w*Math.sin(tilt),w*Math.cos(tilt),length];
        });
        group(centre.toArray(),[-lean,0,0],()=>m.tube(bronze,points,.00174,16,6,true));
      }
      for(const q of both)rod(zinc,[s*.289,.451,q*.191],[s*.307,.451,q*.191],.006,8);
    } else rod(pewter,[s*.293,.453,-.189],[s*.293,.453,.189],.003,4);
  }
}

// A hawser on the 90 cm loading platform of Nos. 28–30. Modelling one
// continuous helix preserves the way a loose tail comes over its neighbours.
export function hawser(m) {
  const {tube,rod,hoop,fine}=m;
  const course=4.71, z=0;
  const point=t=>{
    const a=t*tau-.35,r=.132+t*.0217;
    return [r*Math.cos(a)*1.21,.014+.0016*Math.sin(4*a),z+r*Math.sin(a)];
  };
  const coil=Array.from({length:96},(_,k)=>point(course*k/95));
  const path=[[.027,.016,-.022],[.077,.017,-.067],[.127,.017,-.078],...coil,
    [-.225,.019,-.143],[-.244,.031,-.092],[-.131,.038,.077],[.102,.039,.163],
    [.294,.029,.156],[.365,.015,.134],[.417,.013,.171],[.495,.014,.16]];
  if(!fine) {
    for(let j=0;j<3;j++)hoop(straw,[0,.011,0],.145+j*.035,.021,[pi/2,0,0],18,4,[1.2,1,1]);
    tube(straw,path.slice(-8),.012,10,4);
    return;
  }
  // Three laid strands. Carry the cross section around the cord so the
  // helices follow the bend at the loose end as well as the straight run.
  const spine=new CatmullRomCurve3(path.map(p=>new Vector3(...p)));
  spine.arcLengthDivisions=1400;
  const steps=547, axes=spine.computeFrenetFrames(steps,false);
  for(let ply=0;ply<3;ply++) {
    const strand=[];
    for(let i=0;i<=steps;i++) {
      const t=i/steps, angle=(i*.188+ply/3)*tau;
      const p=spine.getPointAt(t);
      p.addScaledVector(axes.normals[i],.00551*Math.sin(angle));
      p.addScaledVector(axes.binormals[i],.00551*Math.cos(angle));
      strand.push(p.toArray());
    }
    tube([7,[0xe1bc82,0xd5ac74,0xbd975e][ply],1,undefined,(x,y,z)=>
      .68+.22*Math.sin(x*29+z*15)+.09*Math.cos(17*z-41*x)+.095*Math.sin(126*x+34*z)],strand,.00673,548,6);
  }
  for(let k=0;k<19;k++) {
    const x=.452+k*.0017;
    hoop([7,0x5b4833],[x,.014,.166-(x-.456)*.25],.0112,.00141,[0,pi*.5+.26,0],11,4);
  }
  const tip=[.49,.014,.161];
  for(let k=0;k<24;k++) {
    const az=tau*k/24,len=.008+.017*m.rand();
    const dy=Math.sin(az),dz=Math.cos(az);
    tube([7,0xd7ae71],[tip,[.498,.015+dy*.007,.159+dz*.008],[.497+len,.015+dy*.012,.158+dz*.012]],.0012,5,4);
  }
  // A few short frayed fibres cross from one laid strand into the next.
  for(let j=0;j<61;j++) {
    const t=m.rand(),i=Math.round(t*steps);
    const a=spine.getPointAt(t),n=axes.normals[i],side=axes.binormals[i];
    if(n.y<0)n.negate();
    const b=a.clone().addScaledVector(n,.013).addScaledVector(side,.009*(m.rand()-.5));
    const c=b.clone().addScaledVector(axes.tangents[i],m.rand()*.019+.007).addScaledVector(n,.006*m.rand());
    tube(straw,[a.toArray(),b.toArray(),c.toArray()],.00026+.00034*m.rand(),3,3);
  }
  rod(straw,path[0],path[1],.011,12);
}
