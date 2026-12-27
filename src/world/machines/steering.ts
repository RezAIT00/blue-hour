import { attribute, Fn, normalLocal, positionLocal, positionPrevious, vec3 } from 'three/tsl';

// The static instance transform is already applied here. The two columns
// of R(yaw + steer) - R(yaw) turn a point about the hub in street space.
// The trim and rim share the same deformation, including in the mirror.
export const turnedWheel=Fn(builder=>{
  if(!builder.geometry?.getAttribute('_arm'))return positionLocal;
  const arm=attribute('_arm','vec2');
  const state=attribute('registration','vec4');
  const dc=state.y,ds=state.z,s=state.w;
  const dx=arm.x.mul(dc).add(arm.y.mul(ds));
  const dz=arm.y.mul(dc).sub(arm.x.mul(ds));
  const delta=vec3(dx,dx.mul(s.sign()).mul(.032),dz).toVar();
  // The change in cosine of the relative rotation is -|delta R|² / 2.
  const c=dc.mul(dc).add(ds.mul(ds)).mul(-.5);
  const nx=normalLocal.x.mul(c).add(normalLocal.z.mul(s));
  const nz=normalLocal.z.mul(c).sub(normalLocal.x.mul(s));
  normalLocal.addAssign(vec3(nx,0,nz).mul(arm.dot(arm).greaterThan(0).select(1,0)));
  positionPrevious.addAssign(delta);
  return positionLocal.add(delta);
})();
