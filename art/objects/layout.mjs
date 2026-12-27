// Cabinetmaker's points, relative to the contact point of the object.
// Yaw about local +Y. +Z is towards an observer of the unturned model.
import {readFileSync,writeFileSync} from 'node:fs';
import {closeViews} from './focus.mjs';
import {routes} from './routes.mjs';
import {entries,FOOT,profile,crossingAt} from './stations.mjs';
const art='art/objects/';
const original=new Set(['crook','hydrant','standpipe']);
const read=name=>JSON.parse(readFileSync(art+name+'.json'));
const fixed=read('placements').filter(p=>original.has(p.name));
// Final lamp on the approach at Grand, indexed in the light bake as well.
if(!fixed.some(p=>p.name==='crook'&&p.block==='canalGrand'&&p.at===138.5)) {
  fixed.push({...fixed.find(p=>p.name==='crook'&&p.at===28.1),at:138.5});
}
const solids=Object.fromEntries(Object.entries(read('solids')).filter(([key])=>original.has(key)));
const box=(a,b,surface='steel')=>({kind:'box',part:0,a,b,radius:0,surface});
const capsule=(a,b,radius,surface='steel')=>({kind:'capsule',part:0,a,b,radius,surface});
Object.assign(solids,{
  oranges:[box([0,.141,0],[.27,.141,.19],'timber')],
  empties:[box([.011,.241,0],[.277,.241,.19],'timber')],
  board:[-1,1].flatMap(s=>[
    {...box([0,.651,s*.132],[.295,.426,.019],'timber'),
      turn:[-s*Math.sin(.1425),0,0,Math.cos(.1425)]},
    ...[-.271,.271].map(x=>capsule([x,.023,s*.315],[x,.277,s*.241],.024,'timber'))
  ]),
  // The baker reads these solids. A single closed box used to paint an
  // opaque black rectangle through the centre of the coil on the dock.
  hawser:[...[-1,1].flatMap(s=>[
    box([0,.017,s*.171],[.162,.016,.049],'cloth'),
    box([s*.204,.016,0],[.062,.015,.128],'cloth')]),
    capsule([.215,.017,.146],[.485,.014,.16],.014,'cloth')],
  cart:[box([0,.593,0],[.713,.346,.371]),box([-.475,1.156,0],[.203,.198,.33]),
    capsule([-.075,.927,-.362],[-.137,2.504,-.317],.02),
    box([-.114,2.005,-.332],[.943,.206,.924],'cloth'),
    capsule([-.353,.194,-.414],[-.353,.194,.414],.188,'rubber')],
  bicycle:[box([0,.529,0],[.55,.246,.094]),box([.396,.947,0],[.041,.049,.272]),
    capsule([-.52,.342,-.003],[-.52,.346,.003],.341,'rubber'),
    capsule([.52,.342,-.003],[.52,.346,.003],.341,'rubber')],
  litter:[capsule([0,.265,0],[0,.595,0],.266)],
  sacks:[capsule([-.193,.19,0],[-.154,.301,0],.192,'rubber'),capsule([.181,.159,.055],[.156,.228,.055],.155,'rubber')],
  cardboard:[box([-.028,.073,0],[.397,.073,.272],'cardboard'),box([-.016,.248,.024],[.208,.104,.148],'cardboard')],
});
Object.assign(solids,{
  tree:[capsule([0,.096,0],[0,2.15,0],.091,'timber'),capsule([0,2.15,0],[.11,3.85,.068],.055,'timber')],
  planter:[capsule([0,.215,0],[0,.327,0],.231,'ironPlate')],
  bicycleBlue:solids.bicycle,
  vault:[box([0,.009,0],[.637,.010,.317],'vaultGlass')],
  vaultWest:[box([0,.010,0],[.758,.012,.377],'vaultGlass')],
  postbox:[box([0,.407,0],[.372,.414,.305]),box([0,.933,0],[.361,.126,.176]),
    capsule([-.09,.813,0],[.09,.813,0],.29),
    ...[-1,1].map(s=>box([s*.388,.908,0],[.035,.023,.098]))],
  newsbox:[box([0,.484,0],[.213,.482,.216]),box([-.079,1.05,.086],[.102,.085,.107])],
  parking:[box([0,1.451,0],[.039,1.454,.016]),box([0,2.5,.025],[.15,.36,.009])],
  parkingShort:[box([0,1.272,0],[.039,1.285,.016]),box([0,2.312,.025],[.1525,.209,.009])],
  cone:[box([0,.025,0],[.184,.024,.184],'rubber'),capsule([0,.128,0],[0,.258,0],.114,'rubber'),
    capsule([0,.296,0],[0,.665,0],.054,'rubber')],
});
solids.evening=solids.newsbox;
Object.assign(solids,{
  trolley:[box([0,.586,-.012],[.185,.578,.037]),box([0,.12,-.146],[.258,.12,.112],'rubber')],
  dairy:[box([0,.273,0],[.166,.273,.166],'rubber')],
  broom:[capsule([0,.11,0],[-.407,1.414,0],.013,'timber')],
  serviceBox:[box([.026,1.166,.102],[.175,.247,.103])],
  handles:[box([0,1.07,-.47],[.097,.224,.041])],
  doormat:[box([0,.008,0],[.399,.008,.2],'rubber')],
  sill:[box([0,.092,0],[.264,.092,.098],'timber')],
  leaves:[box([0,.0015,0],[.051,.0015,.027],'cloth')],
  gutter:[box([.291,.005,.068],[.045,.005,.045],'rubber')],
});
const snap=x=>Math.round(x*1e5)/1e5;
function put(name,x,at,off=0,block='canalGrand',mount){
  const kerb={height:0,surface:''};
  const cross=block==='grand'||block==='spring';
  if(cross&&(!crossingAt(block,x,at,kerb)||kerb.surface!=='pavement'))throw Error('Off corner '+name);
  const y=mount??(name==='hawser'?1.0284:snap(cross?kerb.height:profile(x)));
  const yaw=snap(-Math.sign(x)*Math.PI/2+off);
  if (!solids[name])throw Error('No solids for '+name);
  fixed.push({block,name,x,y,at,yaw,...(mount!==undefined?{mounted:true}:{})});
}

// The east pavement. Keep the sightline to the window of 28–30 clear.
put('bicycleBlue',4.763,63.18,-.046);
put('parking',4.549,64.613,.713);
put('newsbox',4.629,69.844,.44);
put('evening',4.663,70.504,.393);
put('planter',6.006,73.771,.014);
put('cart',4.871,78.37,.016);
put('board',4.802,76.71,1.21);
put('oranges',4.689,79.817,.18);
put('empties',4.988,80.518,-.313);
put('planter',5.883,91.513,.408);
put('planter',5.952,105.886,-1.379);
put('hawser',7.019,104.757,-.127);
put('litter',4.757,87.04,.532);
put('sacks',4.958,87.924,-.463);
put('bicycleBlue',4.689,108.31,.112);
put('parking',4.595,109.454,1.083);
put('tree',5.114,115.771);
put('cone',4.573,119.514,.512);
put('cone',4.754,120.203,-.125);
// Centre row of the three at No. 36. The 17 panels run north from
// 121.37 m with centres at 122.01 m plus multiples of 1.28 m.
put('vault',6.54,132.25);
put('vault',6.54,133.53);
put('planter',6.947,136.962,.972);
put('postbox',4.769,138.823,.172);
put('cardboard',4.863,133.87,.196);
put('sacks',4.66,134.82,2.867);

// West. Keep the film camera's path close to the wall clear beyond 116.
put('litter',-4.806,61.51,-.096);
put('sacks',-4.649,62.356,.137);
put('sacks',-5.084,63.003,-1.422);
put('planter',-5.932,66.803,1.775);
put('postbox',-4.841,71.582,-.067);
put('evening',-4.736,72.412,-.463);
put('parking',-4.542,73.186,-1.316);
put('tree',-5.114,80.258);
put('cardboard',-4.819,85.3,-.55);
put('cone',-4.659,84.374,.513);
put('cone',-4.803,86.471,.376);
put('bicycle',-4.724,95.05,-.088);
put('cardboard',-4.832,108.11,-.116);
put('empties',-4.882,108.981,.151);
put('board',-5.998,65.858,-1.706);
put('litter',-4.797,115.48,1.124);
put('sacks',-4.664,114.74,2.926);
put('parkingShort',-4.55,101.877,-.54);
put('newsbox',-4.617,137.845,-.344);
put('litter',-4.762,139.413,-2.1);

// The return of a door, the shelf that carries the glass and the head of
// the doormat have measured levels of their own. Recheck with O3's survey.
function entry(block,side,at,detail) {
  const open=entries.find(e=>e.block===block&&e.sign===side&&Math.abs(e.at-at)<.01);
  if(!open)throw Error('Missing entry '+at);
  if(detail==='sill'){
    put(detail,snap(side*(open.glass-.214)),snap(open.at),0,block,snap(open.y));
  }else{
    if(open.what!=='door'||(!open.raised&&open.stoop))throw Error('Door depth '+at);
    put(detail,side*open.front,snap(open.at),0,block,snap(open.floor));
    // Steel ribs at 36 stand 14.5 mm proud of the paving. Iron cellar
    // lights project 11.5 mm. Let the rubber back bed into the ridge tops.
    const lift=open.id==='36'?.0145:open.front>7.62?.0115:0;
    put('doormat',side*7.298,snap(open.at+.032),.012,block,
      snap(open.raised?FOOT+open.stoop:profile(7.298)+lift));
  }
}
// Work below the window and the last delivery, in gaps between the platforms.
put('dairy',4.629,61.842,.28);
put('broom',4.7225,61.517,.28);
put('trolley',4.826,66.464,-.374);
put('dairy',4.716,81.255,-.154);
put('trolley',-4.891,97.021,.31);
put('dairy',-4.625,98.028,.181);
put('dairy',4.629,109.968,-.138);
put('broom',4.6755,110.303,Math.PI-.138);
put('trolley',4.836,123.813,.26);
put('serviceBox',7.589,126.513,.001);
entry('canalGrand',1,129.015,'handles');
entry('canalGrand',-1,76.039,'handles');
entry('canalGrand',-1,122.796,'handles');
entry('canalGrand',1,74.1,'sill');
entry('canalGrand',1,85.5,'sill');
// Small things on the wet side of the kerb. The last three metres of
// Canal to Grand are deliberately clear for the crossing.
for(const [side,spots] of [[1,[58.04,63.51,65.307,68.885,72.44,78.912,80.552,
  86.627,89.811,95.722,100.06,105.33,108.728,111.638,116.566,121.18,128.821,133.041,137.934]],
  [-1,[60.132,64.155,67.014,72.856,77.866,80.12,83.09,87.47,90.74,94.719,97.902,101.114,
    108.43,115.419,123.8,131.37,138.09]]]){
  for(const [i,station] of spots.entries())put((i+(side>0?1:0))%4===2?'gutter':'leaves',4.049*side,station);
}

routes(put,entry);

const lines=(list,indent='  ')=>'[\n'+list.map(v=>indent+JSON.stringify(v)).join(',\n')+'\n'+indent.slice(2)+']';
const forms='{\n'+Object.entries(solids).map(([k,v])=>'  "'+k+'": '+lines(v,'    ')).join(',\n')+'\n}';
for (const dir of [art,'src/world/objects/']) {
  writeFileSync(dir+'placements.json',lines(fixed)+'\n');
  writeFileSync(dir+'solids.json',forms+'\n');
}

// Eye positions measured in the coordinate frame of the corresponding model.
const views=read('shots').filter(s=>!/^(yard|crown|close)|^mailWet$/.test(s.name));
function see(name,at,eye,aim,focalLengthMm=29,forward=false) {
  const p=fixed.find(p=>p.at===at);
  const map=([x,y,z])=>[snap(p.x+Math.cos(p.yaw)*x+Math.sin(p.yaw)*z),snap(p.y+y),snap((forward?-1:1)*(Math.cos(p.yaw)*z-Math.sin(p.yaw)*x))];
  views.push({name:'yard'+name,space:'block',block:p.block,at,
    position:map(eye),target:map(aim),focalLengthMm,time:1.54,empty:true});
}
see('Cart',78.37,[1.977,1.629,2.718],[0,1.183,-.146],26);

see('Bicycle',95.05,[.36,.697,1.907],[0,.511,0],30);
see('Wheel40',95.05,[-.041,.589,.462],[-.101,.408,.045],26);
see('Litter',87.04,[-.16,1.435,1.884],[-.311,.454,0],29);
see('Sacks',62.356,[-.353,.482,.912],[0,.264,.06],28);
see('Boxes',108.11,[.634,.705,.879],[0,.203,0],32);
see('Oranges',79.817,[.308,.587,.644],[0,.191,0],28);
see('Board',76.71,[-.203,.89,-1.431],[0,.564,0],30);
see('Hawser',104.757,[.087,.704,.266],[-.115,.015,.018],20);
see('Post',71.582,[-.721,1.061,2.113],[.11,.584,.02],32);
see('News',69.844,[-1.611,1.632,1.417],[-.263,.565,.194],33);
see('StreetSign',64.613,[-.398,2.534,-1.271],[0,2.491,0],33);
see('Cones',119.514,[.317,.73,1.244],[0,.346,0],29);
see('Vault',132.25,[.057,.638,.658],[-.033,.01,.155],24);

see('Planter',91.513,[.221,1.118,1.306],[0,.359,0],28);
see('Tree',80.258,[2.171,2.063,6.642],[0,2.532,0],25);
see('Crown',80.258,[1.418,3.394,4.26],[.028,4.096,.176],28);
see('TreeFull',80.258,[2.61,2.07,8.088],[0,2.703,0],25);
see('Iron',80.258,[.18,.769,.931],[0,.141,.19],24);
see('CartStreet',78.37,[6.75,1.767,4.6],[.214,1.2,-.08],35);
const inspect=(name,at,eye,aim,lens)=>see(name,at,eye,aim,lens,true);
// Measure the working distance to the nearest surface in the picture.
inspect('Cart40',78.37,[.417,1.342,.438],[.223,.993,.155],25);
inspect('Boxes40',108.11,[.39,.55,.546],[.171,.26,.204],25);
inspect('Bin40',87.04,[-.182,1.079,.558],[-.073,.803,.217],27);
inspect('Vault40',132.25,[.091,.334,.436],[-.029,.014,.2],26);
inspect('Fruit40',79.817,[.223,.527,.392],[.037,.213,.133],26);
inspect('Hinge40',76.71,[.666,.514,.121],[.298,.421,.021],25);
inspect('Rope40',104.757,[.105,.373,.163],[-.057,.026,.023],23);
inspect('Towel',78.37,[-.842,1.51,.957],[-.468,1.352,.129],29);
inspect('Counter',78.37,[.472,1.468,.58],[.232,1.013,.026],29);
inspect('Drip',78.37,[.127,1.708,1.152],[-.054,1.882,.488],26);
inspect('Gas',78.37,[-1.524,.693,.52],[-.862,.514,-.01],32);
inspect('Toward',78.37,[-.874,1.562,.997],[-.38,1.076,.048],25);
inspect('MailMetre',138.823,[-1.311,1.053,-.734],[-.222,.749,-.07],29);
inspect('MailEnd',138.823,[-.802,.931,-.238],[-.337,.814,-.01],27);
inspect('MailBack',138.823,[-.676,1.169,-1.262],[0,.601,0],28);
inspect('Band',119.514,[.375,.563,.527],[0,.392,0],29);
inspect('Bark',115.771,[.267,1.216,.531],[-.053,1.138,.024],31);
inspect('Trolley',66.464,[.978,.829,1.497],[.025,.621,-.032],26);
inspect('Crates',61.842,[.388,.651,.753],[.021,.276,.013],26);
inspect('Knot',78.37,[.394,1.23,.354],[.392,1.035,.04],32);
inspect('BoardFoot',76.71,[.53,.143,.548],[.271,.091,.28],29);
inspect('Spill',63.51,[.24,.649,.326],[.26,.012,.034],28);
inspect('Gutter',63.51,[.046,.496,.34],[.044,.012,.003],24);
inspect('Silt',80.12,[.15,.359,.228],[.012,.012,0],23);
inspect('Grip',63.18,[.43,1.185,.481],[.454,.874,.07],27);
inspect('PapersPole',64.613,[-.398,1.317,.722],[0,1.225,0],28);
inspect('Bells',129.015,[.061,1.291,-.143],[.471,1.305,-.351],27);
inspect('Handles',129.015,[.251,1.188,-.052],[.008,1.112,-.427],28);
inspect('Meter',126.513,[-.326,1.172,.963],[.079,1.079,.141],26);
inspect('Sill',74.1,[.498, .348,1.014],[.027,.133,-.015],32);
inspect('Bib',126.513,[.039,.707,.521],[.194,.498,.073],33);
inspect('Broom',61.517,[.474,.611,1.193],[.097,.418,.009],30);
inspect('Mat',129.047,[-.09,.628,.577],[.028,.007,0],30);
see('Vendor',78.37,[-2.08,1.618,2.016],[0,.994,-.109],31);
see('Messenger',95.05,[0,.725,-1.331],[0,.514,-.05],20);
see('Letters',71.582,[.089,1.40,2.314],[0,.551,0],30);
see('Papers',69.844,[-.204,.99,1.784],[0,.558,0],34);
// Same 163 mm lens and shift as the northern street match. Compare with
// a medium lens centred on the same crown, just across the LOD boundary.
const north={name:'crownNorth',space:'block',block:'canalGrand',at:5.663027,
  position:[1.29172,1.476939,0],target:[1.2168024,2.4219885,9.954962],rollDegrees:.9366719,
  shiftY:-.740740741,focalLengthMm:163.3375193,time:1.5,empty:true,night:0,rain:0};
views.push(north);
for(const focal of [28,54,66]){
  const view={...north,name:'crown'+focal,shiftY:0,target:[-5.114,3.52,74.594973],focalLengthMm:focal};
  views.push(view);
}
// The crossing belongs to the block it follows. From block origin
// positive z in a shot is the direction of travel.
function frame(name,block,at,position,target,focalLengthMm=28) {
  views.push({name:'yard'+name,space:'block',block,at,position,target,focalLengthMm,time:1.54,empty:true});
}
const A='canalGrand',B='broomeSpring';
for (const back of [23,25,27,29,31,33])
  frame('Stages'+back,A,80.258-back,[-2.17,2.17,0],[-5.114,3.8,back],28);
frame('Canal',A,7.4,[.711,1.5,-5],[5.554,.966,3],34);
frame('Porter',A,34.524,[2.678,1.277,-2.566],[4.785,.533,-.274],31);
frame('Grand',A,143.4,[.117,1.983,-5.16],[6.984,1.149,3.414],27);
frame('GrandWest',A,143.4,[-2.43,1.376,7.779],[-8.323,.884,1.671],32);
frame('GrandLate',A,143.4,[.187,1.675,5.116],[5.35,1.348,14.69],28);
frame('Broome',B,6.121,[-1.051,1.906,-6.071],[4.71,1.12,3.168]);
frame('Books',B,32.417,[5.642,1.63,-.477],[7.88,1.176,.101],34);
frame('Tandem',B,89.846,[1.173,1.365,-2.93],[5.414,1.145,-.208]);
frame('Folds',B,79.43,[-2.116,1.577,-2.788],[-6.826,.634,1.859],38);
frame('Spring',B,145.8,[-.55,1.784,-4.935],[-6.844,.993,1.463]);
frame('SpringEast',B,145.8,[4.127,1.745,8.67],[10.642,.956,2.497],28);
frame('SpringLate',B,145.8,[-1.637,1.71,7.611],[-9.112,.644,12.927]);
views.push(...await closeViews(views,fixed));
const match=JSON.parse(readFileSync('tools/critic/match.json')).find(s=>s.name==='wet');
if(!match)throw Error('The critic camera has moved');
views.push({...match,name:'mailWet'});
writeFileSync(art+'shots.json',lines(views)+'\n');
