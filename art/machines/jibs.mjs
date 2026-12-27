// Three shop hoists, with the bearing centres kept on the original survey.
// Model in physical metres, then normalise just the span for the anchor solver.
// This keeps the section of an inclined tie circular at a 7.62 m street front.
import { signs, Builder, v } from './geometry.mjs';

export function beams(target) {
  for(const type of ['derrick','lattice','knee','roof']){
    const b=type+'_steel', g=new Builder();
    const span=type==='roof'?9.977:7.62;
    const paint={derrick:0x923c23,lattice:0x5f736c,knee:0x303741,roof:0xc1892a}[type];
    const black=0x22292d, iron=0x494c50, zinc=0xa1a6a4;
    const plate=(col,c,d)=>g.box(b,col,c,d);
    const line=(col,a,z,r)=>g.rod(b,col,a,z,r,8,r,true);
    const bolt=(x,y,z,r=.021)=>g.rod(b,zinc,[x,y,z],[x,y,z+Math.sign(z)*.019],r,6);
    const bar=(col,a,z,w,t=w)=>g.rail(b,col,a,z,w,t);
    // All trolleys run on the same lower flange. The section above it
    // changes from a deep I to open bracing or a hollow cantilever.
    plate(paint,[(span-.23)/2,.149,0],[span+.41,.039,.275]);
    plate(black,[-.244,.182,0],[.043,.19,.325]);
    plate(paint,[(span-.13)/2,.241,0],[span+.39,.169,.045]);
    if(type!=='roof'){
      for(const s of signs){
        const z=s*.392;
        plate(paint,[span-.046,.377,z],[.119,3.25,.149]);
        for(const y of [-1.123,.238,1.847]){
          plate(black,[span+.014,y,z],[.281,.233,.285]);
          for(const dz of signs)g.rod(b,zinc,[span-.151,y,z+dz*.088],[span-.121,y,z+dz*.088],.027,6);
        }
      }
      plate(iron,[span-.052,.233,0],[.193,.44,.973]);
      plate(iron,[span-.071,-1.123,0],[.171,.166,.951]);
    }
    if(type==='derrick'){
      plate(iron,[(span-.18)/2,.377,0],[span+.31,.16,.033]);
      plate(paint,[(span-.18)/2,.465,0],[span+.31,.041,.266]);
      for(const x of [.028,1.42,3.014,4.61,6.22,7.432])plate(paint,[x,.316,0],[.026,.324,.259]);
      plate(paint,[span-.065,2.449,0],[.131,.147,1.085]);
      for(const s of signs){
        const z=s*.407;
        plate(iron,[span-.074,2.207,z],[.094,.73,.124]);
        // Stays are real spans in install() so that a distant strand still covers a pixel.
        line(zinc,[.502,.575,s*.13],[.869,.673,s*.144],.049);
        bar(iron,[span-1.81,.154,s*.105],[span-.089,-1.123,z],.093,.071);
        plate(black,[.09,.457,s*.102],[.111,.194,.079]);
        bolt(.083,.495,s*.143);
      }
    } else if(type==='lattice') {
      plate(paint,[(span-.17)/2,.339,0],[span+.29,.042,.332]);
      for(const s of signs){
        const z=s*.132;
        bar(paint,[-.177,.606,z],[span,.993,z],.074,.063);
        for(let i=0;i<=13;i++){
          const x=-.174+i*.561, top=.606+(x+.177)*.04963;
          bar(paint,[x,.331,z],[x,top,z],.048,.052);
          if(i<13)bar(iron,[x,i%2?top:.332,z],[x+.561,i%2?.333:top+.027,z],.061,.046);
          plate(iron,[x,.356,z],[.091,.098,.069]);
          bolt(x,.346,s*.167,.016);
        }
        bar(paint,[span-.096,-1.126,s*.386],[span-2.459,.154,z],.141,.099);
        bar(iron,[span-1.353,-.415,s*.251],[span-1.25,.173,z],.072,.121);
        plate(iron,[span-.06,1.041,s*.29],[.175,.219,.529]);
      }
      for(const x of [.07,2.054,4.731,5.957])plate(0xc5b486,[x,.236,.027],[.231,.13,.008]);
    } else if(type==='knee') {
      plate(paint,[(span-.12)/2,.327,0],[span+.241,.259,.235]);
      plate(iron,[(span-.12)/2,.464,0],[span+.32,.02,.279]);
      for(const s of signs){
        const z=s*.115;
        bar(paint,[span-.101,-1.099,s*.369],[3.15,.166,z],.19,.124);
        bar(iron,[span-.147,.318,s*.298],[4.927,-.375,s*.23],.087,.087);
        for(const x of [.24,3.124,5.16,7.004]){
          plate(0x985323,[x,.317,s*.127],[.181,.247,.014]);
          for(const i of signs)bolt(x,.317+.084*i,s*.136);
        }
        plate(black,[3.167,.163,z],[.359,.224,.076]);
        bar(iron,[span-.482,.479,z],[span-.089,1.841,s*.37],.117);
      }
    } else {
      // A window-washing rig has two independent sheaves, a roof saddle,
      // a backstay and counterweights behind the parapet.
      plate(paint,[(span+2.2)/2,.306,0],[span+2.87,.218,.224]);
      for(const s of signs){
        const z=s*.382;
        plate(iron,[span,-.166,z],[.236,1.159,.152]);
        plate(black,[span+.178,-.758,z],[.736,.113,.298]);
        bar(iron,[span-.69,.308,s*.079],[span-.142,-.651,z],.063);
        // Both lines to the seat and ballast are fitted after the span is scaled.
        bar(zinc,[span,.319,z],[span,1.95,z],.085);
      }
      plate(zinc,[span,1.909,0],[.251,.128,.901]);
      plate(zinc,[span,.382,0],[.17,.192,.91]);
      for(let i=0;i<6;i++)plate(iron,[span+1.58+i*.151,.501,0],[.146,.593,.651]);
    }
    const rec=g.records.get(b),normal=v([0,0,0]);
    for(let i=0;i<rec.xyz.length;i+=3) {
      rec.xyz[i]/=span;
      rec.n[i]*=span;
      normal.fromArray(rec.n,i).normalize().toArray(rec.n,i);
    }
    target.records.set(b,rec);
  }
}
