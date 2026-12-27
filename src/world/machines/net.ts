import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// A periodic coverage mask for eleven knitted courses in a 90 mm panel.
// The threads double at the knots. The material kit supplies the relief.
// The hole ratio stays below half so a fine net becomes solid in the last mip.
export function meshCoverage() {
  const size=128, data=new Uint8Array(size*size*4);
  const f=(a:number)=>Math.abs(a-Math.round(a));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(x+y*size)*4, u=(x+.5)/size,v=(y+.5)/size;
    const warp=13*u+.113*Math.sin(Math.PI*2*11*v);
    const weft=11*v+.075*Math.sin(Math.PI*2*13*u);
    const vertical=f(warp), horizontal=f(weft);
    const rib=vertical<.187, tie=horizontal<.164;
    const bright=rib&&tie?208:rib?255:226;
    data[i]=data[i+1]=data[i+2]=bright;
    data[i+3]=tie||rib?255:0;
  }
  const map=new DataTexture(data,size,size);
  map.name='machines.net';
  map.wrapS=map.wrapT=RepeatWrapping;
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
