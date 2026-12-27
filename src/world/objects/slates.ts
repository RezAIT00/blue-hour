import { BufferAttribute, type BufferGeometry } from 'three';
import type { BlockId } from '../../contracts';
import { drawView } from './sections';

// Left to right in each row, in the order used by art/objects/chalk.py.
export const slates=['coffee','flowers','soup','keys'] as const;
type Slate=typeof slates[number];
const signs:Record<BlockId,Record<number,Slate>>={
  canalGrand:{12.621:'coffee',14.978:'flowers',65.858:'keys',76.71:'soup'},
  broomeSpring:{10.941:'flowers',23.22:'keys',29.223:'coffee',83.106:'flowers',91.77:'coffee',123.286:'soup'},
};

export function boardAt(block:BlockId|null,at:number):Slate{
  const face=block&&signs[block][at];
  if(!face)throw Error('No chalk face at '+block+' '+at);
  return face;
}

/** Both faces of the A-frame use one quadrant of tile 15.
 * Share the vertex buffers, index and bounds. Only the print coordinates
 * and the cut of oak on the rails differ, including in the reflection. */
export function lettered(source:BufferGeometry,face:Slate){
  const copy=drawView(source),src=source.getAttribute('uv');
  const uv=new BufferAttribute(new Uint16Array(src.count*2),2,true);
  const slot=slates.indexOf(face),col=slot%2,row=slot>>1;
  const grain=[0,5,-4,3][slot],wear=[0,-5,5,2][slot];
  for(let i=0;i<src.count;i++){
    let x=2048*src.getX(i),y=2048*src.getY(i);
    if(x>=1536&&y>=1536){
      x=1536+col*256+(x-1536)*.5;
      y=1536+row*256+(y-1536)*.5;
    }else if(x>=1024&&x<1536&&y>=1575&&y<1656){
      // Keep the tide mark at the foot of the post. Rows 39–119 are oak.
      x+=grain;
      y+=wear;
    }
    uv.setXY(i,x/2048,y/2048);
  }
  copy.attributes={...source.attributes,uv};
  return copy;
}
