// Two triangles span the flat of the right-hand lid. Interpolate the
// existing steel and its baked occlusion at points under the spring tongs.
// The four edges stay unsplit and the colour falls off as the arms rise.
import {BufferAttribute,ShapeUtils,Vector2} from 'three';
import assert from 'node:assert/strict';

export function trayContact(g) {
  const p=g.attributes.position, indices=Array.from(g.index.array);
  const corners=[];
  for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-.9985)<1e-6&&p.getX(i)>-.26&&p.getX(i)<.01)
    corners.push(i);
  assert.equal(corners.length,4);
  const first=indices.findIndex((i,k)=>k%3===0&&corners.includes(i)&&
    indices.slice(k,k+6).every(j=>corners.includes(j)));
  assert(first>=0);
  const face=indices.splice(first,6),[a,b,c,,d]=face;
  assert.deepEqual(face,[a,b,c,b,d,c]);
  assert.equal(p.getX(a),p.getX(b));
  assert.equal(p.getZ(a),p.getZ(c));

  // Rows along the lid in metres, half width of penumbra, centre transmission.
  const samples=[],across=[-1,-.32,0,.32,1];
  const rows=[[-.037,.029,1],[-.019,.025,.18],[-.005,.027,.26],
    [.021,.034,.47],[.073,.044,.64],[.129,.049,.67],[.182,.043,.53]];
  for(const [z,width,k] of rows){
    const x=-.138-Math.tan(.12)*(z-.106);
    for(const t of across){
      const u=(x+t*width-p.getX(a))/(p.getX(c)-p.getX(a));
      const v=(z-p.getZ(a))/(p.getZ(b)-p.getZ(a));
      assert(u>0&&u<1&&v>0&&v<1);
      samples.push([u,v,k+(1-k)*t*t]);
    }
  }
  for(const [key,attribute] of Object.entries(g.attributes)){
    const n=attribute.itemSize,old=attribute.array;
    const data=new Float32Array(old.length+n*samples.length);
    data.set(old);
    let at=old.length;
    for(const [u,v,k] of samples)for(let i=0;i<n;i++){
      const value=old[a*n+i]*(1-u-v)+old[c*n+i]*u+old[b*n+i]*v;
      data[at++]=key==='color'?value*k:value;
    }
    g.setAttribute(key,new BufferAttribute(data,n));
  }
  // Fill the gap between the sample grid and the original four corners.
  const start=p.count, step=across.length, end=start+samples.length, border=[];
  for(let i=start;i<start+step;i++)border.push(i);
  for(let i=start+2*step-1;i<end;i+=step)border.push(i);
  for(let i=end-2;i>=end-step;i--)border.push(i);
  for(let i=end-2*step;i>start;i-=step)border.push(i);
  const pos=g.attributes.position, xy=i=>new Vector2(pos.getX(i),pos.getZ(i));
  const all=[a,b,d,c,...border];
  for(const [i,j,k] of ShapeUtils.triangulateShape(all.slice(0,4).map(xy),[border.map(xy)]))
    indices.push(all[i],all[k],all[j]);
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<step-1;i++){
    const k=start+j*step+i;
    indices.push(k,k+step,k+1,k+1,k+step,k+step+1);
  }
  g.setIndex(indices);
}
