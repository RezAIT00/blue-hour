// Read existing paired pictures. For the field over the steps measure
// the median light and the share of isolated bright points. Restrict
// the count to this band to exclude the big, ballistic spray.
import path from 'node:path';
import sharp from 'sharp';
const before='out/critic/film/g1-final/frames',after=path.join('out/S4',process.argv[2]);
sharp.concurrency(1);
for(const frame of [380,386,400]) {
  const regions=frame===380?[605,1165]:frame===386?[621,1511]:[112,1312];
  const name=String(frame).padStart(6,'0')+'.jpg';
  const images=await Promise.all([before,after].map(dir=>sharp(path.join(dir,name)).greyscale().raw().toBuffer()));
  console.log('frame',frame);
  const rows=[];
  const step=frame===400?80:40;
  for(let x=regions[0];x<regions[1];x+=step) {
    const data=images.map(image=>{
      const v=[];
      let n=0;
      for(let j=620;j<781;j++)for(let i=x;i<x+step;i++){
        const k=i+j*1920;
        const d=image[k];
        if(d>Math.max(image[k-4],image[k+4])+24)n++;
        v.push(d);
      }
      v.sort((a,b)=>a-b);
      return [v[v.length>>1],n];
    });
    rows.push([x, data[0][0],data[1][0],data[0][1],data[1][1]].join('\t'));
  }
  console.log('x     old50 new50 oldPts newPts\n'+rows.join('\n'));
}
