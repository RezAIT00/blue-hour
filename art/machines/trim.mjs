// Parked lights are unpowered. Bake their red tint into the coloured
// seals. One finish covers wheel trim, edges and reflector dishes.
// Apply the same partition to the mirror and its full-resolution source.
export function trim(g,body) {
  for(const part of [body,'coarse']){
    const fold=(to,from,tint)=>{
      const target=g.records.get(part+'_'+to),name=part+'_'+from;
      const r=g.records.get(name);
      if(!r)return;
      if(!target)throw Error('Missing '+part+'_'+to);
      const start=target.xyz.length/3;
      for(const key of ['xyz','n','uv'])for(const u of r[key])target[key].push(u);
      for(let i=0;i<r.rgb.length;i++)target.rgb.push(r.rgb[i]*(tint?tint[i%3]:1));
      for(const index of r.index)target.index.push(index+start);
      g.records.delete(name);
    };
    fold('rubber','plastic');
    fold('rubber','emitter',part==='coarse'?null:[.385,.019,.008]);
    fold('aluminium','chrome');
  }
}
