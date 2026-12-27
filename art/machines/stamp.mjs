import {skin} from './coach.mjs';

// Pack four corners in a reserved range of linear vertex colours. The existing
// trim/steel draws have no UVs. The high bit separates the lorry from the taxi.
// U is screen-right seen from *outside*, including the reversed front panel.
export function stamp(g,ink,x,y,z,d,lorry=false){
  const edge=dy=>[-1,1].map(k=>[x+d*k*.153,y+dy,z]);
  skin(g,ink,0xffffff,[edge(-.067),edge(.067)],false,(_p,_n,c,[u,v])=>{
    c.setRGB((.5+u+2*v+(lorry?4:0))/8,0,1);
  });
}
