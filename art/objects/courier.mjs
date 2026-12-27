import {pi,tau,both,steel,zinc,cream,black,tyre,hose,pewter,brass,chrome,bronze,rust} from './detail.mjs';

// 622 x 35 road tyres. Front hub to rear hub 1.04 m. Chain on the right.
// Small wheels made of iron serve as stands on this street.
export function bicycle(m,paint=0xa53424) {
  const {box,hoop,rod,tube,ball,fine}=m;
  const enamel=[3,paint],rim=[0,0xe5d9c8],seat=[2,0x492f20];
  const back=-.52,front=.52,H=.343,crank=[-.102,.279,0],head=[.329,.827,0],
    fork=[.383,.669,0],joint=[-.236,.712,0],nose=[.264,.986,0];
  // Horizontally elongated ring rack and base shoes.
  hoop(black,[0,.421,-.132],.403,.024,[0,0,0],fine?40:12,fine?7:4,[.813,1,1]);
  box(black,[0,.012,-.132],[.295,.026,.108],.012);
  if(fine)for(const s of both)for(const j of both)
    rod(zinc,[s*.118,.019,-.132+j*.031],[s*.118,.034,-.132+j*.031],.01,6);
  for(const x of [back,front]) {
    const n=fine?48:14, width=x===back?.065:.05;
    hoop(tyre,[x,H,0],.33,.018,[0,0,0],n,fine?8:4);
    hoop(rim,[x,H,0],.307,.008,[0,0,0],n,fine?5:3,[1,1,1.55]);
    rod(zinc,[x,H,-width-.009],[x,H,width+.009],.019,fine?10:5);
    if(fine) {
      for(const s of both) {
        hoop([2,0x8b7560],[x,H,.015*s],.325,.003,[0,0,0],40,4);
        rod(pewter,[x,H,s*(width-.016)],[x,H,s*(width-.01)],.026,12);
        rod(chrome,[x,H,s*(width+.005)],[x,H,s*(width+.018)],.012,6);
      }
      // Cross-three lacing. No spokes coincide in the frontal view.
      for(let i=0;i<32;i++) {
        const a=i*tau/32, b=a+((i%4<2)?1:-1)*.91,s=(i%2===0)?1:-1;
        rod(steel,[x+.023*Math.sin(b),H+.023*Math.cos(b),s*(width-.015)],
          [x+.307*Math.sin(a),H+.307*Math.cos(a),s*.002],.00112,4,.00098,true);
      }
      rod(black,[x+.305,H,0],[x+.277,H,0],.0028,6);
      // Crown and stays of the mudguards. Further down at the back.
      const start=x===back?-.14:.81;
      const end=x===back?3.53:2.6;
      m.sheet(enamel,32,4,(u,v)=>{
        const a=start+u*(end-start),r=.36+.008*Math.sin(v*pi);
        return [x+r*Math.cos(a),H+r*Math.sin(a),(v-.5)*.047];
      },true);
      for(const s of both) {
        const to=[x+(x===back?-.351:.227),x===back?.43:.62,s*.02];
        rod(zinc,[x,H,s*width],to,.0028,5);
      }
    } else for(let i=0;i<5;i++){
      const a=i*pi/5;
      rod(zinc,[x-.3*Math.cos(a),H-.3*Math.sin(a),0],[x+.3*Math.cos(a),H+.3*Math.sin(a),0],.00185,3,.00185,true);
    }
  }
  const part=(a,b,r,c=enamel)=>rod(c,a,b,r,fine?12:5,r,true);
  part(crank,fork,.019);
  part(crank,[-.247,.749,0],.0165);
  part([.326,.835,0],[.387,.657,0],.02);
  part([-.239,.715,0],[.339,.797,0],.014);
  part([-.244,.743,0],[-.286,.895,0],.013,chrome);
  part(head,[.288,.946,0],.013,chrome);
  part([.29,.941,0],[.388,.979,0],.015,zinc);
  for(const s of both) {
    part(crank,[back,H,s*.065],.01);
    part(joint,[back,H,s*.065],.0085);
    if(fine)tube(enamel,[fork,[.406,.622,s*.047],[.461,.433,s*.049],[front,H,s*.05]],.0115,9,9);
    else part(fork,[front,H,s*.05],.0115);
    // Non-parallel riser bars and paired brake hoods.
    const grip=[.313,.996,s*.284];
    if(fine) {
      tube(chrome,[[.388,.976,0],[.392,.978,s*.08],[.363,.991,s*.151],grip],.0115,10,9);
      part([.353,.994,s*.18],grip,.016,seat);
      part([.366,.991,s*.15],[.408,.989,s*.169],.0095,tyre);
      part([.408,.989,s*.169],[.37,.986,s*.254],.0045,zinc);
      tube(hose,[[.397,.985,s*.169],[.489,.899,s*.139],[.448,.772,s*.066],[.378,.692,s*.023]],.0025,13,5);
      rod(black,[back,H,s*.065],[-.687,.741,s*.065],.004,6);
      rod(chrome,[back,H,s*.065],[-.416,.741,s*.065],.004,6);
      rod(chrome,[back-.201,.741,s*.066],[-.231,.741,s*.066],.005,6);
    } else part([.388,.976,0],grip,.015,seat);
  }
  if(fine) {
    part([.344,.78,0],[.35,.765,0],.021,cream);
    for(const a of [.658,.829])rod(chrome,[.383-(a-.669)*.34,a,0],[.383-(a-.669)*.34-.003,a+.009,0],.023,12);
    rod(black,[-.243,.738,0],[-.248,.755,0],.019,12);
    tube(hose,[[.38,.823,.016],[.332,.774,.026],[-.221,.687,.018],[-.348,.659,.018]],.0026,13,5);
    for(let j=0;j<7;j++) {
      const x=-.706+j*.048;
      rod(zinc,[x,.741,-.067],[x,.741,.067],.004,5);
    }
    box(black,[-.722,.723,0],[.019,.047,.127],.008);
    box([13,0xac2119],[-.735,.724,0],[.012,.031,.111],.005);
    // Caged pedals, chainring spider and a diagonal chain return.
    hoop(pewter,[crank[0],crank[1],.057],.084,.008,[0,0,0],28,6);
    for(let j=0;j<5;j++) {
      const a=.68+j*tau/5;
      part([crank[0],crank[1],.057],[crank[0]+.086*Math.sin(a),crank[1]+.086*Math.cos(a),.057],.008,zinc);
    }
    rod(pewter,[back,H,.038],[back,H,.058],.038,16);
    const chainOil=[1,0x585148];
    const loop=[[back,H+.038,.055],[crank[0],crank[1]+.086,.055],
      [crank[0]+.084,crank[1],.055],[crank[0],crank[1]-.086,.055],[back,H-.038,.055]];
    // The upper run is taut. The return sags by only 6 mm.
    rod(chainOil,loop[0],loop[1],.005,7);
    tube(chainOil,[loop[3],[-.308,.24,.055],loop[4]],.005,8,6);
    tube(chainOil,loop.slice(1,4),.005,18,6);
    tube(chainOil,[loop[4],[back-.038,H,.055],loop[0]],.005,12,6);
    for(let i=0;i<33;i++) {
      const x=back+.0127*i, y=H+.038-i*.000485;
      box(zinc,[x,y,.059],[.0065,.006,.002]);
      box(pewter,[x,y,.0594],[.0025,.0025,.002]);
    }
    for(let i=0;i<42;i++) {
      const a=i*tau/42;
      box(pewter,[crank[0]+.089*Math.cos(a),crank[1]+.089*Math.sin(a),.058],[.009,.005,.01],0,[0,0,a]);
    }
    for(const s of both) {
      const x=crank[0]+s*.109,y=crank[1]+s*.129;
      part([crank[0],crank[1],s*.073],[x,y,s*.073],.012,pewter);
      rod(zinc,[x,y,s*.07],[x,y,s*.125],.005,6);
      box(tyre,[x,y,s*.124],[.076,.019,.079],.004,[0,0,.13]);
      box([13,0xf6a120],[x-.036,y,s*.124],[.006,.01,.054]);
      for(let k=-2;k<=2;k++)box(hose,[x+.012*k,y+.009+.0016*k,s*.124],[.005,.005,.073],.001);
    }
    // Encased chain pulled tight around the rack and the top tube.
    const chain=[[.11,.748,.031],[.156,.795,.007],[.202,.766,-.09],[.16,.776,-.159],
      [.099,.802,-.132],[.065,.707,-.069],[.071,.689,.02]];
    tube(black,chain,.0108,30,8,true);
    box(steel,[.084,.706,.021],[.042,.055,.039],.007,[0,0,-.46]);
    rod(brass,[.084,.705,.041],[.084,.705,.046],.01,9);
    // Lightly padded sprung saddle. The nose points forward.
    for(const s of both) {
      rod(pewter,[-.278,.871,0],[-.378,.902,s*.048],.004,6);
      rod(pewter,[-.278,.871,0],[-.159,.901,s*.012],.004,6);
      hoop(chrome,[-.37,.895,s*.044],.016,.0035,[0,0,0],10,5);
    }
    ball(seat,[-.327,.926,0],[.09,.031,.081],16,9,[0,0,-.09]);
    ball(seat,[-.231,.92,0],[.103,.021,.035],14,8);
    box(black,[.363,.967,0],[.034,.04,.043],.007);
    rod(black,[.361,.956,0],[.422,.956,0],.021,12);
    rod(cream,[.42,.956,0],[.425,.956,0],.018,12);
    // Front courier basket, downward braces and leather straps.
    const rim=(y,r)=>{
      const w=.118+r,d=.145+r;
      const pts=[[-w,0,-d*.64],[-w,0,d*.64],[-w*.58,0,d],[w*.58,0,d],[w,0,d*.64],[w,0,-d*.64],[w*.58,0,-d],[-w*.58,0,-d]];
      tube(black,pts.map(([x,_,z])=>[.575+x,y,z]),.0033,22,5,true);
    };
    for(let j=0;j<4;j++)rim(.742+j*.063,j*.0066);
    for(let j=0;j<22;j++) {
      const a=tau*j/22, dx=Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.46,dz=Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.46;
      rod(black,[.575+.119*dx,.741,.14*dz],[.575+.139*dx,.933,.163*dz],.0025,5,.0025,true);
    }
    for(const s of both) {
      part([front,H,s*.062],[.63,.742,s*.119],.004,zinc);
      part([.394,.929,s*.089],[.452,.909,s*.107],.009,seat);
    }
    box(black,[.575,.739,0],[.239,.009,.263],.004);
    // Two real loads so the couriers have different silhouettes. A roll in
    // brown paper and a folded jacket, held by a rubber strap.
    if(paint===0xa53424){
      m.group([-.55,.803,0],[0,.08,0],()=>{
        box([6,0xb18958],[0,0,0],[.268,.116,.177],.014);
        box([14,0xfffbec,1,[13,139,189,353]],[.01,.06,0],[.063,.002,.117]);
        for(const s of both)tube(black,[[.071*s,-.081,-.055],[.071*s,-.051,-.093],
          [.071*s,.05,-.09],[.071*s,.06,0],[.071*s,.05,.09],[.071*s,-.081,.055]],.0037,13,5);
      });
    }else{
      // An open canvas carrier with a rolled lip and three stitched pockets.
      // The drawing tubes rest on the bottom and lean against the rear trim.
      const olive=[8,0x777952],binding=[5,0x806448],stitch=[8,0xc1bb91];
      box(olive,[.574,.749,0],[.216,.014,.231],.004);
      for(const s of both) {
        box(olive,[.574+s*.106,.792,0],[.006,.086,.229],.002);
        box(olive,[.574,.79,s*.112],[.211,.083,.007],.002);
        rod(binding,[.469,.831,s*.112],[.68,.831,s*.112],.0052,9);
        rod(binding,[.574+s*.106,.831,-.112],[.574+s*.106,.831,.112],.0052,9);
        box(olive,[.559+s*.033,.785,0],[.003,.067,.213],.001);
        for(let k=0;k<26;k++)box(stitch,[.474+.008*k,.82,s*.116],[.0049,.0012,.001]);
      }
      for(let j=0;j<3;j++){
        // Three tubes of drawings, different heights and a folded corner.
        const x=.501+.066*j,h=[.333,.294,.258][j];
        m.group([x,.756,-.062+.054*j],[.302-.046*j,0,.042-.045*j],()=>{
          m.turn([6,[0xad7044,0xe3cba1,0xe8ddbd][j]],[0,0,0],[[.024,0],[.024,h],[.021,h+.0007],[.021,h-.055]],20);
          rod([2,0x41271b],[0,h-.057,0],[0,h-.055,0],.021,17);
          rod([13,j?0x605049:0x7c1916],[0,h-.063,0],[0,h-.058,0],.0248,18,.0248,true);
          m.sheet([14,0xfffbec,1,[13,139,189,353]],8,3,(u,v)=>{
            const a=(1-u)*1.8+.17*j;
            return [.0245*Math.cos(a),h-.149+.084*v,.0245*Math.sin(a)];
          });
          // The top of a rolled print has a visible spiral, with the free
          // edge of the sheet half an inch above the cardboard tube.
          m.sheet([6,0xf8edd5],66,3,(u,v)=>{
            const angle=.5+j+u*2.7*tau,r=.0107+.009*u;
            return [r*Math.cos(angle),h-.038+v*(.049+.004*Math.cos(angle)+.008*(1-u)**6),r*Math.sin(angle)];
          });
        });
      }
    }
    for(const side of both) {
      // Short overlaps of grip tape with the end held by a stitched tab.
      const along=d=>[.353-.04*d,.994+.002*d,side*(.18+.104*d)];
      for(let j=0;j<7;j++)rod([2,0x37312c],along(j/7),along(j/7+.09),.0167,10,.0167,true);
      box([13,0xf8b02e],[.593,.516,side*.004],[.066,.018,.007],.002,[0,0,-.393]);
    }
    m.sheet([14,0xd8c3a6,1,[226,130,127,119]],5,3,(u,v)=>[.486+.174*u,.78+.098*v+.01*u,.167+.012*v+.008*Math.sin(pi*u)]);
    for(const x of [.503,.642])tube(tyre,[[x,.845,.15],[x,.859,.183],[x,.882,.181],[x,.872,.153]],.0012,9,4,true);
  } else {
    box(seat,[-.262,.918,0],[.253,.045,.132]);
    box(black,[-.528,.735,0],[.424,.019,.134]);
    box(black,[.575,.74,0],[.241,.014,.265]);
    for(const y of [.817,.93])for(const s of both) {
      box(black,[.575,y,.146*s],[.25,.006,.007]);
      box(black,[.575+s*.125,y,0],[.006,.006,.295]);
    }
    rod(pewter,[-.102,.279,.044],[-.102,.279,.07],.081,9);
  }
  rod(chrome,[-.102,.279,-.077],[-.102,.279,.077],.023,fine?12:5);
}
export function bicycleBlue(m) { bicycle(m,0x31515a); }
