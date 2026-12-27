import {BufferGeometry, Float32BufferAttribute, Mesh} from 'three';
import {MeshBasicNodeMaterial} from 'three/webgpu';

// Broad sky occlusion is supplied by the lighting kit. A thin film in the
// footprint also darkens the mirror where a tyre, carton or foot meets it.
// All of one block draws together. All coordinates are relative to its entry.
type Patch = readonly [x:number,z:number,width:number,depth:number,strength:number,squareness?:number];
const patches: Record<string,Patch[]> = {
  trolley:[[0,.082,.209,.137,.72,.44],[-.224,-.146,.072,.1,.92],[.224,-.146,.072,.1,.92]],
  dairy:[[0,0,.207,.211,.87,.35]],broom:[[0,0,.191,.061,.85,.41]],
  serviceBox:[[.07,.046,.107,.11,.68]],
  cart:[[0,0,.976,.582,.57,.53],[-.353,-.399,.197,.11,.94],[-.353,.399,.197,.11,.94],[.553,.019,.122,.088,.91]],
  bicycle:[[0,-.132,.196,.092,.82,.47],[.52,0,.176,.064,.88],[-.52,0,.176,.064,.88],[0,0,.763,.166,.23]],
  litter:[[0,0,.385,.385,.85]],
  sacks:[[-.184,0,.322,.282,.83],[.186,.059,.249,.212,.84]],
  cardboard:[[0,0,.435,.349,.89,.36],[.134,.353,.182,.161,.45,.47]],
  oranges:[[0,0,.349,.258,.91,.34]],empties:[[0,0,.349,.258,.91,.34]],
  board:[[-.271,.316,.074,.068,.76],[.271,.316,.074,.068,.76],
    [-.271,-.316,.074,.068,.76],[.271,-.316,.074,.068,.76]],
  hawser:[[0,0,.306,.257,.77],[.375,.158,.112,.027,.48]],
  hydrant:[[0,0,.164,.164,.76]],crook:[[0,0,.34,.34,.62]],
  postbox:[[0,0,.469,.362,.83,.41]],newsbox:[[0,0,.292,.289,.83,.42]],
  parking:[[0,0,.126,.12,.61]],cone:[[0,0,.238,.238,.77,.43]],
  planter:[[0,0,.349,.349,.76]],tree:[[0,0,.984,.68,.84,.37]],
};
patches.bicycleBlue=patches.bicycle;
patches.evening=patches.newsbox;
const fade=[[0,1],[.51,.94],[.691,.657],[.849,.173],[1,0]];

export function residue() {
  const material=new MeshBasicNodeMaterial();
  material.name='objects.settled';
  material.vertexColors=true;
  material.transparent=true;
  material.fog=false;
  material.toneMapped=false;
  material.depthWrite=false;
  return material;
}
export function printing() {
  const pos:number[]=[], color:number[]=[], index:number[]=[];
  const count=12;
  const runs:{at:number;start:number;length:number}[]=[];
  function add(name:string,x:number,y:number,z:number,yaw:number,slopeX:number,slopeZ:number) {
    const first=index.length,c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [dx,dz,width,depth,opacity,shape=1] of patches[name]??[]) {
      const start=pos.length/3;
      for(let j=0;j<fade.length;j++) {
        const [r,a]=fade[j];
        for(let k=0;k<count;k++) {
          const angle=k/count*Math.PI*2;
          const u=Math.cos(angle), v=Math.sin(angle);
          const qx=dx+width*r*Math.sign(u)*Math.abs(u)**shape;
          const qz=dz+depth*r*Math.sign(v)*Math.abs(v)**shape;
          const offset=c*qx+s*qz;
          const dzWorld=c*qz-s*qx;
          pos.push(x+offset,y+slopeX*offset+slopeZ*dzWorld+.00135,z+dzWorld);
          // Keep the middle of the rope coil open. The foot of each board
          // and the ring of rope carry their own small occlusion patches.
          const alpha=name==='hawser'&&dx===0?[0,.24,1,.66,0][j]:a;
          color.push(0,0,0,opacity*alpha);
          const from=start+j*count+k, to=start+j*count+(k+1)%count;
          if(j>0)index.push(from-count,to,from,to-count,to,from-count);
        }
      }
    }
    if(index.length>first)runs.push({at:-z,start:first,length:index.length-first});
  }
  function mesh(material:MeshBasicNodeMaterial) {
    if(!index.length)return;
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(pos,3));
    g.setAttribute('color',new Float32BufferAttribute(color,4));
    // One static index buffer in street order. Only the short part of it
    // that can be distinguished from the baked shade needs a draw.
    runs.sort((a,b)=>a.at-b.at);
    const ordered:number[]=[];
    for(const run of runs){
      const from=run.start;
      run.start=ordered.length;
      for(let k=0;k<run.length;k++)ordered.push(index[from+k]);
    }
    g.setIndex(ordered);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const node=new Mesh(g,material);
    node.name='objects.contact';
    node.matrixAutoUpdate=false;
    node.renderOrder=-2;
    return node;
  }
  function range(shadow:Mesh|undefined,at:number,distance:number) {
    if(!shadow)return;
    let left=0,right=runs.length;
    while(left<right && runs[left].at<at-distance)left++;
    while(right>left && runs[right-1].at>at+distance)right--;
    shadow.visible=right>left;
    if(right>left){
      const lo=runs[left].start,hi=runs[right-1];
      shadow.geometry.setDrawRange(lo,hi.start+hi.length-lo);
    }
  }
  return {add,mesh,range};
}
