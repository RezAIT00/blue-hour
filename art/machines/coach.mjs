// Common patch and mapping tools for the three vehicles. Coordinates in metres.
import { BufferGeometry, Float32BufferAttribute } from 'three';
export const mix=(a,b,t)=>a+(b-a)*t;
export const line=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
// Patches with shared normals. Across columns then down rows gives the outward face.
export function skin(g,name,color,rows,flip=false,tint) {
  const positions=[],uv=[],index=[],width=rows[0].length;
  for(let j=0;j<rows.length;j++) for(let i=0;i<width;i++){
    positions.push(...rows[j][i]);
    uv.push(i/(width-1),j/(rows.length-1));
    const d=j*width+i,k=d-1,b=d-width,a=b-1;
    if(i&&j) index.push(...(flip?[a,d,b,a,k,d]:[a,b,d,a,d,k]));
  }
  const geom = new BufferGeometry().setIndex(index);
  geom.setAttribute('position',new Float32BufferAttribute(positions,3));
  geom.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geom.computeVertexNormals();
  g.add(name,geom,color,[0,0,0],null,tint);
}

export function enamel(rec) {
  // Dominant-axis unwrap, with the runs vertical on the doors and normal to the gutters above.
  for(let i=0;i<rec.xyz.length;i+=3){
      const [x,y,z]=rec.xyz.slice(i,i+3),[nx,ny,nz]=rec.n.slice(i,i+3).map(Math.abs);
      // Shift signed, tiled coordinates into a single UNORM16 layout.
      // The shared vehicle material restores the 32 repeats. With repeat
      // wrap, the integer bias of 16 makes no change to the sample.
      rec.uv[2*i/3]=.5+(nx>ny&&nx>nz?z:x)/(.684*32);
      rec.uv[2*i/3+1]=.5+(ny>nx&&ny>nz?z:-y)/(.684*32);
  }
}
