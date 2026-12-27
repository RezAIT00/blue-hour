// This function runs entirely inside a game page. Update O5's native camera
// even when S4's low lens is on screen. This keeps the shoulder rig current
// at the return cut. Never skip, slow down or advance a game step here.
export function installInsert({ first,back,spec }) {
  const e=window.__bluehour.engine;
  const camera=e.slots.find((s)=>s.key==='camera').module;
  const game=camera.render.bind(camera);
  const image=e.slots.find((s)=>s.key==='light').module.lab.image;
  if(typeof image.cut!=='function') throw new Error('Cannot clear image history at the edit');
  const target=e.camera.position.clone();
  const position=spec.position,aim=spec.target;
  camera.render=(ctx,f)=>{
    game(ctx,f);
    const i=window.__criticFrame;
    if (i===first||i===back) image.cut();
    if (!(i>=first && i<back)) return;
    const { position:p,distance }=ctx.interpolated;
    const c=ctx.camera;
    if (spec.name !== 'skimG1') {
      const roadZ=p.z+distance;
      const mm=spec.focalLengthMm;
      if(spec.name==='nozzles'){
        // Keep the lens out of both exhaust cones during the rising burst.
        c.position.set(p.x-.94,p.y+.85,p.z+1.86);
        target.set(p.x,p.y+1.04,p.z+.22);
      }else if(spec.name==='pavement'){
        // The camera stays at the tip of the kerb while she passes.
        c.position.set(spec.side,ctx.street.roadHeight(spec.at)+1.28,roadZ-spec.at);
        target.set(p.x,p.y+.54,p.z);
      }else if(spec.name==='parcel'){
        const tray=ctx.pieces.flatMap(b=>b.deliveries).find(a=>a.id===spec.delivery);
        if(!tray)throw Error('Missing delivery '+spec.delivery);
        const box=e.slots.find(s=>s.key==='game')?.ctx.world.getObjectByName('parcel in the air');
        if(!box)throw Error('The parcel was absent from the game scene');
        const tx=tray.hatch.x-Math.sign(tray.hatch.x)*.29;
        const ty=ctx.street.roadHeight(tray.at)+tray.hatch.y-tray.hatch.height/2+.145;
        if(box.visible){
          target.copy(box.position);
          window.__parcelPictures=(window.__parcelPictures??0)+1;
        }
        else if(tray.state==='done')target.set(tx,ty,roadZ-tray.at);
        else ctx.courierVisual.joint('handRight',target);
        const t=Math.max(0,Math.min(1,(target.x-.5)/(tx-.5)));
        // Track inside the lamp arm while the parcel crosses the kerb.
        c.position.set(1.42+3.86*t-1.14*Math.sin(Math.PI*t),target.y+.55,target.z+2.55);
        target.y+=.06;
      }else throw Error('Unknown insert '+spec.name);
      c.up.set(0,1,0);
      c.lookAt(target);
      c.fov=360*Math.atan(18/mm/c.aspect)/Math.PI;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      window.__criticInsert=i;
      return;
    }
    // art/fx/skim.mjs. Match in rendered time, one 120 Hz tick after the
    // beginning of the encoded frame. Integral of smoothstep velocity.
    let at=distance,x=p.x;
    const tracking=(spec.advance??0)/9.32;
    const settle=6.32+tracking;
    if(f.time>=settle){
      const t=Math.min(1,(f.time-settle)/.22);
      const piece=ctx.pieces.find((v)=>v.block==='canalGrand');
      if(!piece) throw new Error('Expected the Canal block at the skim');
      at=piece.startDistance+98.6781+(spec.advance??0)+9.32*.22*(t-t**3+.5*t**4);
      x=0;
    }
    const y=ctx.street.roadHeight(at), z=p.z+distance-at;
    c.position.set(x+position[0],y+position[1],z-position[2]);
    const rise=Math.max(0,Math.min(1,(f.time-(spec.tiltAt??6.38))/(spec.tiltTime??.53)));
    target.set(x+aim[0],y+aim[1]+(spec.lift??0)*rise*rise*(3-2*rise),z-aim[2]);
    c.up.set(0,1,0);
    c.lookAt(target);
    c.fov=360*Math.atan(18/spec.focalLengthMm/c.aspect)/Math.PI;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    window.__criticInsert=i;
  };
}
