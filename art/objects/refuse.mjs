import {pi,tau,both,zinc,tyre,black,pewter,white,red,bronze,sack,tape,carton,fibre,straw,cream,tar} from './detail.mjs';

// 24 in x 33.5 in rolled steel. The fitted liner falls back over the rim,
// caught among some of the uprights. The split seam is opposite the clips.
export function litter(m) {
  const {hoop,box,sheet,rod,turn,fine,rand}=m, green=[3,0x24453a], close=[4,0x201f1f];
  const rib=fine?44:12;
  turn(green,[0,0,0],[[.15,-.004],[.235,-.004],[.246,.021],[.247,.049],[.242,.065],[.244,.075]],rib);
  rod([2,0x141518],[0,.008,0],[0,.065,0],.23,rib);
  if(fine) {
    for(let k=0;k<40;k++) {
      const a=k*tau/40,s=Math.sin(a),c=Math.cos(a);
      box(green,[s*.263,.437,c*.263],[.017,.789,.006],.002,[.067,a,0,'YXZ']);
      if(k%4===0) {
        for(const [y,r] of [[.061,.247],[.438,.27],[.795,.294]])
          rod(bronze,[r*s,y,r*c],[(r+.009)*s,y,(r+.009)*c],.0053,6);
      }
    }
    for(const [r,y] of [[.25,.177],[.254,.244],[.266,.442],[.28,.621],[.286,.72]])hoop(green,[0,y,0],r,.004,[pi/2,0,0],40,5);
  } else rod(green,[0,.058,0],[0,.815,0],.235,12,.287,true);
  for(const [r,y] of [[.246,.067],[.268,.436],[.294,.791]]) {
    turn(green,[0,y,0],[[r-.006,-.021],[r+.003,-.02],[r+.004,.018],[r,.021],[r-.005,.021]],rib);
  }
  if(fine) {
    turn(green,[0,0,0],[[.288,.785],[.294,.802],[.303,.813],[.305,.83],[.302,.842],[.289,.851],[.266,.847],[.26,.841],[.26,.798]],44);
    hoop(zinc,[0,.847,0],.293,.0027,[pi/2,0,0],44,5);
    // Translucent-looking dark folds, kept opaque for early depth rejection.
    sheet(sack,66,15,(u,v)=>{
      const a=tau*u;
      const b=.871+.006*Math.sin(a*7.0);
      const r=.213+.041*v+(.006-v*.004)*Math.sin(17*a+Math.sin(a*6)+v*8);
      return [r*Math.sin(a),.06+v*(b-.076),r*Math.cos(a)];
    },false);
    sheet(sack,84,9,(u,v)=>{
      const a=u*tau,t=.59+.41*Math.cos(a+2.1), drop=.022+.126*t+.052*Math.sin(a*3)**2;
      const r=.25+.072*Math.sin(Math.min(v*2.3,1)*1.59)+(.002+.012*v)*Math.sin(21*a+v*4)+.004*v*Math.sin(43*a-v*8);
      return [r*Math.sin(a),.854+.041*Math.sin(v*pi*1.31)-drop*v**2+.006*Math.sin(a*7.0),r*Math.cos(a)];
    },true);
    for(let i=0;i<10;i++) {
      const a=rand()*tau,d=.188*rand();
      const centre=[Math.sin(a)*d,.74+rand()*.049,Math.cos(a)*d];
      m.group(centre,[rand(),a,.34],()=>{
        sheet(i===5?carton:close,10,7,(u,v)=>[
          .137*(u-.5)+.011*Math.cos(11*v),.046*Math.sin(pi*u)*Math.sin(pi*v)+.012*Math.sin(18*u+v),
          .135*(.5-v)+.007*Math.sin(17*u)]);
      });
    }
    m.group([.117,.759,-.055],[.36,0,-.55],()=>{
      rod(cream,[0,0,0],[0,.115,0],.034,14,.046);
      rod(black,[0,.113,0],[0,.124,0],.048,14,.045);
      rod(red,[0,.042,0],[0,.088,0],.039,14,.044);
    });
    m.group([-.072,.802,.043],[.39,.23,.036],()=>{
      box([13,0xc2b7a1],[0,0,0],[.132,.028,.088],.007);
      box([13,0xddd3bf],[0,.004,0],[.139,.004,.093],.002);
      box([13,0xe9ddc7],[0,.015,0],[.116,.006,.073],.003);
      box([14,0xe6d5bd,1,[229,269,269,124]],[0,.0184,0],[.078,.001,.036]);
    });
    rod(tyre,[0,.72,0],[0,.77,0],.254,32);
  } else {
    rod(black,[0,.746,0],[0,.854,0],.317,14,.305);
    rod(cream,[.117,.759,-.055],[.155,.882,-.02],.038,6,.047);
  }
}

// Two tied refuse bags. Folds are drawn into their respective knots rather
// than being a common noise layer on a sphere.
export function sacks(m) {
  const {sheet,turn,hoop,tube,rod,group,rand,fine}=m;
  function sackOf(phase,height,radius,lean) {
    const bend=t=>lean*t*t;
    const knot=height-.065;
    const courses=[[.56,-.006],[.86,.03],[1,.19],[.96,.48],[.81,.7],[.5,.84],[.17,.95],[.077,1]];
    const wall=(u,v)=>{
      const a=tau*u,k=Math.min(6,Math.floor(v*7)),s=v*7-k;
      const r=radius*(courses[k][0]*(1-s)+courses[k+1][0]*s),y=courses[k][1]*(1-s)+courses[k+1][1]*s;
      const layer=a+phase+.147*Math.sin(3*a+y*6)-.183*y;
      const crease=.083*Math.cos(9*layer)+.043*Math.sin(a*19-y*5)+.094*Math.sin(4*a+phase+y*3);
      const w=r*(1+crease+.036*Math.cos(a*2-y*17));
      return [Math.sin(a)*w+bend(y),y*(knot+.026*Math.sin(2*a+phase)*(1-y)),Math.cos(a)*w*.88];
    };
    sheet(sack,fine?72:11,fine?26:7,wall);
    rod(black,[0,-.006,0],[0,.036,0],radius*.63,fine?16:7);
    if(fine) {
      for(let j=0;j<6;j++) {
        const a=j/6,u=a+.018*Math.sin(j+phase),k=rand();
        tube([4,0x373637],[wall(u,.47+.2*k),wall(u,.7),wall(u,.78),wall(u,.92)],[.003,.004,.002][j%3],10,5);
      }
      for(const i of both) {
        hoop(black,[lean+i*.017,knot+.033,0],.024,.006,[.3,.7*i,.8*i],14,5,[.68,1.33,1]);
        sheet(sack,7,4,(u,v)=>[lean+(u-.5)*(.024+.049*v)+i*.06*v,knot+.055*v+.006*Math.sin(11*u),
          -.033*v+.011*Math.sin(13*u+phase)],true);
      }
      const tie=phase>.5?[13,0xa6b8aa]:[13,0xe77041];
      hoop(tie,[lean,knot-.003,0],radius*.095,.007,[pi/2,.3,0],13,5);
      tube(tie,[[lean,knot,0],[lean+.03,knot-.014,.033],[lean+(phase>.5?-.011:.041),knot-.064,.055]],.004,7,4);
    } else turn(black,[lean,knot,0],[[.02,-.03],[.019,.012],[.044,.055]],6);
  }
  group([-.19,0,0],[0,-.3,0],()=>sackOf(.32,.517,.21,.081));
  group([.186,0,.059],[0,.46,0],()=>sackOf(.9,.389,.169,-.045));
}

// Flat cartons under two cords. The liner softens at the cut edges. A
// free corner over the last box rolls around the unsupported edge.
export function cardboard(m) {
  const {box,tube,sheet,group,fine,rand}=m;
  const edge=[6,0x75482a], cut=[6,0xc69c6e];
  const ease=t=>.5-.5*Math.cos(pi*t);
  for(let k=0;k<8;k++) {
    const w=.594+.082*Math.sin(k*5.53), d=.482+.036*Math.cos(k), y=k*.018+.0055;
    const x=.045*Math.sin(3*k), z=.034*Math.cos(1.9*k);
    const dye=[carton,fibre,[6,0xb58c65],[6,0xdbad76]][k%4];
    const top=k===7;
    // Shade the top liner and its tape in the open carton's own axes.
    const contact=stock=>top&&fine?[...stock,1,undefined,(x,y,z)=>{
      const c=Math.cos(.147),s=Math.sin(.147);
      const dx=Math.abs(c*(x+.016)+s*(z-.024))-.208;
      const dz=Math.abs(c*(z-.024)-s*(x+.016))-.148;
      return .12+.88*Math.min(1,Math.max(0,Math.max(dx,dz)+.006)/.036);
    }]:stock;
    group([x,y,z],[0,.088*Math.sin(k*6.8),0],()=>{
      if(!fine&&!top) {
        box(k===0?tar:dye,[0,.001,0],[w,.015,d]);
        return;
      }
      // ux and vz run from 0 to 1. Bend the complete cross section,
      // carrying inner plies and the loose brown facing round the turn.
      function folded(ux,vz,lift) {
        const a=2*ux-1,b=2*vz-1,corner=(a*b)**10;
        const excess=top?(.108+.115*(1-vz)**2.4)*(1-ux)**4:0;
        let px=.5*w*a-excess-.012*a*corner, pz=.5*d*b-.015*b*corner;
        const loose=Math.max(0,(Math.abs(px+x)-.232)/.13);
        const wave=.0012*Math.sin(7*b+4*k)+.0017*Math.cos(12*a+b*3+k);
        pz+=.002*Math.sin(k+7*ux)*b**6;
        let py=.002+wave*(.39+loose*.31)-.0022*corner;
        if(top) {
          // Inner edge follows the seventh fold. The radius increases
          // towards the drier end where only the very tip turns over.
          const run=Math.max(0,-px-.414);
          const r=.041+.112*vz,angle=Math.min(1.46,run/r),tail=run-angle*r;
          px+=run-(r+lift)*Math.sin(angle)-tail*Math.cos(angle);
          py-=r*(1-Math.cos(angle))+tail*Math.sin(angle);
          py+=lift*Math.cos(angle)+.003*(1-vz)*Math.sin(14*ux)*a**4;
          if(px+x>.24)py-=.021*loose**2*(.58+.42*vz);
        } else {
          py+=lift-k*.00116*loose**2*(1.05+.42*Math.sin(k-.8+b));
        }
        return [px,py,pz];
      }
      const nu=fine?(top?24:9):8,nv=fine?(top?10:6):3;
      const layer=(u,v,h)=>folded(ease(u),ease(v),h);
      const face=(c,h)=>sheet(c,nu,nv,(u,v)=>layer(u,1-v,h));
      face(contact(dye),.0114);
      if(fine)sheet(k===0?tar:carton,nu,nv,(u,v)=>layer(u,v,-.0075));
      // Separate the dark flutes from the exposed lighter cut of the liners.
      for(const s of [0,1]){
        const along=(u,h)=>layer(u,s,h),across=(v,h)=>layer(s,v,h);
        function band(edgeAt,count,dir) {
          for(const [c,low,high] of fine?[[cut,-.0075,-.0048],[edge,-.0048,.007],[dye,.007,.0114]]:[[edge,-.0075,.0114]]){
            sheet(c,count,1,(t,v)=>edgeAt(dir?t:1-t,low+(high-low)*v),false,[.5,high-low]);
          }
        }
        band(along,nu,s);
        band(across,nv,!s);
        if(!fine)continue;
        // Compressed zigzags of the broken medium. Keep them on the
        // connecting chord of each segment as the boards sag.
        for(const [edgeAt,n,axis,sign] of [[along,nu,2,2*s-1],[across,nv,0,2*s-1]]) {
          if(axis===0&&s===1)continue;
          const cuts=axis===0?30:27;
          for(let j=0;j<cuts;j++) {
            const u=.5+(j-cuts*.5+.5)/(cuts*1.42);
            sheet(fibre,1,1,(a,b)=>{
              const t=(u+.002*(a-.5)+.006*(j%2?1-b:b))*n,i=Math.floor(t);
              const h=-.004+b*.0102,left=edgeAt(i/n,h),right=edgeAt((i+1)/n,h);
              return left.map((v,l)=>v+(right[l]-v)*(t-i)+(l===axis?.00065*sign:0));
            });
          }
        }
      }
      if(!fine)return;
      if(k===3||k===6||top) {
        // Tape follows the crown. A wrinkled end peels off on the free side.
        sheet(contact(tape),3,12,(u,v)=>{
          const [tx,ty,tz]=folded(.5+(.041+(u-.5)*.058+v*.013)/w,1-v,.0128);
          return [tx,ty+.006*(u*v)**8,tz];
        });
      }
    });
  }
  if(fine) {
    for(const s of both) {
      const x=s*.238-.006, left=s<0;
      // Tight turns at the four exposed corners and straight runs touching
      // the fifth and seventh sheets where they have slipped out of line.
      const front=left?.273:.288,back=left?-.244:-.222;
      const offset=left?-.274:-.296;
      tube(straw,[[x,.149,0],[x,.149,.19],[x,.148,front-.009],[x,.146,front+.004],
        [x,.137,front+.006],[x,.116,left?.278:.294],[x,.058,left?.285:.296],
        [x,.012,.298],[x,.001,.295],[x,.0005,.271],[x,.001,.041],[x,.0005,-.215],
        [x,0,-.225],[x,.016,left?-.253:-.276],[x,.042,left?-.262:-.286],[x,.099,offset],
        [x,.11,offset+.004],[x,.14,back-.011],[x,.149,back],[x,.15,-.13]],.0026,106,7,true);
      tube(straw,[[x,.15,.09],[x-.012,.153,.103],[x,.157,.117],[x+.015,.153,.113],[x+.038,.15,.144]],.0023,12,6);
      for(let knot=0;knot<3;knot++)
        m.hoop(straw,[x,.15,.098+.004*knot],.0042,.0019,[0,-.21,.16],11,5);
    }
    sheet(fibre,8,5,(u,v)=>[.022+u*.239,.036-v*.036+.024*Math.sin(pi*v)*Math.cos(u*pi),.23+.211*v+.018*u],true);
  }
  // The carton has collapsed at one corner. Compute the same rim for
  // both walls at a seam and for the hinge of the flap meeting each wall.
  group([-.016,.145,.024],[0,-.147,0],()=>{
    const w=.416,d=.296,h=.192;
    box(edge,[0,.003,0],[w-.009,.009,d-.009],.003);
    for(const s of both)for(const end of [true,false]) {
      const wide=end?d:w, along=end?2:0, out=end?0:2;
      const board=end?carton:fibre;
      const nu=fine?(end?11:15):4, nv=fine?7:2;
      const wall=(u,v,t=0)=>{
        const a=end?s:2*u-1,b=end?2*u-1:s;
        const dent=v**2*((1-a)*(1-b)*.25)**3;
        const round=(a*b)**10;
        const x=a*(w/2-.0055*round)+v*(.008*Math.sin(4*b+.7*a)*(1-b*b)+.004*b)+.023*dent;
        const z=b*(d/2-.0055*round)+v*(.007*Math.cos(6*a-.8*b)*(1-a*a)-.004*a)+.013*dent;
        const y=v*(h-.031*dent+.005*b+.004*Math.sin(4*a-2*b));
        const p=[x,y,z];
        p[out]+=s*t;
        return p;
      };
      function flap(u,v,t=0) {
        const p=wall(u,1);
        // Bend along the grain. Integrate the angle so the sheet keeps
        // its length even where a sodden tip hangs almost vertically.
        const a=2*u-1;
        const turn=end?(s>0?1.27:1.08):(s>0?.83:.07);
        const drop=end?(s>0?.52:.88-.39*a):(s>0?1.07+.51*a:1.39-.59*a);
        const frail=(a**8)*v**3;
        const length=(end?.138:.156)-.019*frail+.0026*Math.sin(17*u+6*s)*v;
        const angle=turn+.091*Math.sin(5*u+3*s)+.18*s*a;
        const avg=angle-.5*drop*v, arc=2*length*Math.sin(.5*drop*v)/drop;
        p[out]+=s*(arc*Math.cos(avg)-t*Math.sin(angle-drop*v));
        p[1]+=arc*Math.sin(avg)+t*Math.cos(angle-drop*v)
          -.009*frail+.0035*v*v*Math.sin(10*u+5*v);
        p[along]-=.015*a*frail+.006*s*v*v;
        return p;
      }
      const flip=end?s===1:s===-1;
      // Two real skins and a cut edge around the free end. No coincident
      // back faces with different grain directions to flicker in the rain.
      const surface=(c,wid,n,sample,reverse,thickness)=>{
        const point=(u,v,t)=>sample(ease(reverse?1-u:u),v,t);
        sheet(c,wid,n,(u,v)=>point(u,v,thickness));
        if(!fine)return;
        sheet(c,wid,n,(u,v)=>point(1-u,v,-thickness));
        sheet(cut,wid,1,(u,v)=>point(u,1,(2*v-1)*thickness));
        for(const side of [0,1])sheet(edge,n,1,(u,v)=>point(side,side?1-u:u,(2*v-1)*thickness));
      };
      surface(board,fine?nu:2,fine?4:1,wall,flip,.00235);
      surface(board,nu,nv,flap,!flip,.0019);
      if(!fine)continue;
      // Dark hinge and short fibres along the broken edge.
      sheet(edge,nu,1,(u,v)=>flap(ease(u),v*.026,.0022));
      if(!end)sheet(tape,3,5,(u,v)=>wall(.5+(.032+(u-.5)*.049)/wide,.008+v*.978,.0037));
      if(!end&&s>0) {
        const sticker=(x,y,t)=>wall(.5+(x-.079-.081*y)/w,(.098+y+.081*x)/h,t);
        sheet(white,6,5,(u,v)=>sticker((u-.5)*.111,(v-.5)*.071,.0047+.0033*(u*v)**7));
        const line=(x,y,width,height)=>sheet(black,1,1,(u,v)=>
          sticker(x+(u-.5)*width,y+(v-.5)*height,.0058));
        for(let j=0;j<19;j++)line(-.044+j*.0026,-.01,j%5?.0012:.0022,.016);
        for(let j=0;j<4;j++)line(-.007,.006+.0053*j,.076-rand()*.029,.00135);
      }
    }
    if(fine)box(cream,[.094,.024,0],[.129,.034,.105],.008,[.121,.748,.026]);
  });
}
