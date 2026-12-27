import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, SphereGeometry, Vector3 } from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import {
  attribute, cameraPosition, cos, dot, float, Fn, fwidth, mix, normalGeometry, normalize, positionGeometry,
  select, sin, smoothstep, varying, vec3, vec4,
} from 'three/tsl';
import type { GameContext } from '../contracts';
import type { Air } from './air';

type V3 = Node<'vec3'>;

// Relative to the moving band in models.ts, facing +Z. Leave enough
// room between rows for two opposing wingbeats and a bank at the wrist.
const flock = [
  [-0.771, 0.082, -0.211], [-0.481, -0.126, 0.307], [-0.325, 0.122, -0.334],
  [-0.061, -0.081, -0.013], [0.221, 0.129, 0.316], [0.479, -0.123, -0.319], [0.771, 0.115, 0.033],
] as const;

export function flockGeometry() {
  const pos:number[]=[], rgb:number[]=[], joints:number[]=[], offsets:number[]=[], idx:number[]=[];
  const eye = new SphereGeometry(1,7,4), tint = new Color(), local = new Vector3();
  const shell = eye.getAttribute('position'), triangles = eye.getIndex()!;
  for (let i=0; i<flock.length; i++) {
    const [x,y,z] = flock[i]!, phase = 2.417*i + 0.26;
    const scale = 0.954 + 0.055*Math.sin(phase), grey = 0.85 + 0.147*Math.cos(i*1.842);
    const rose = i === 3 || i === 5, pied = i === 2;
    // Part 0 torso, 1 wing, 2 leg, 3 neck. The extra width on
    // the outside of a pinion is free to bend behind the shaft.
    function add(u:number,v:number,w:number,part=0,flex=0,detail=1) {
      pos.push(u*scale,v*scale,w*scale);
      rgb.push(tint.r*detail*grey,tint.g*detail*grey,tint.b*detail*grey);
      joints.push(part,flex,phase,i);
      offsets.push(x,y,z,scale);
      return pos.length/3-1;
    }
    function oval(cx:number,cy:number,cz:number,rx:number,ry:number,rz:number,col:number) {
      const first=pos.length/3;
      tint.setHex(col);
      for (let j=0;j<shell.count;j++) {
        local.fromBufferAttribute(shell,j);
        add(cx+local.x*rx,cy+local.y*ry,cz+local.z*rz);
      }
      for (let j=0;j<triangles.count;j++) idx.push(first+triangles.getX(j));
    }
    const belly = pied?0xece8df:rose?0xccbbb3:0xc4cbd4;
    const collar = rose?0x785b69:0x375963;
    // Sections of one skin from the tail to the cere. The chest
    // projects in front of the shoulders and turns up into the throat.
    const spine = [
      [-0.124,-0.019,0.006,0.008,0x505564],[-0.099,-0.015,0.032,0.021,0x87919b],
      [-0.062,-0.012,0.051,0.041,belly],[-0.021,-0.004,0.061,0.054,belly],
      [0.016,0.001,0.062,0.056,belly],[0.043,0.006,0.057,0.056,belly],
      [0.065,0.014,0.049,0.058,0x8994a4],[0.082,0.023,0.042,0.057,collar],
      [0.093,0.038,0.035,0.045,collar],[0.106,0.056,0.031,0.032,pied?0xc4cbca:0x535c6d],
      [0.121,0.061,0.029,0.028,0x5f6978],[0.133,0.062,0.022,0.022,0x596577],
      [0.142,0.061,0.012,0.013,0x555966],[0.149,0.058,0.009,0.009,0xbab3a2],
      [0.162,0.054,0.007,0.005,0x625951],[0.173,0.047,0.0009,0.001,0x262029],
    ] as const;
    const sides = 12;
    for (const [w,cy,rx,ry,color] of spine) {
      const first=pos.length/3;
      tint.setHex(color);
      for (let j=0;j<sides;j++) {
        const a=j*Math.PI*2/sides;
        const neck=w>0.057 && w<0.104;
        add(Math.sin(a)*rx,cy+Math.cos(a)*ry,w,neck?3:0,0,0.88+0.1*Math.cos(a));
        if (w===spine[0][0]) continue;
        const a0=first+j,a1=first+(j+1)%sides;
        idx.push(a0-sides,a0,a1-sides,a1-sides,a0,a1);
      }
    }
    // Fan of overlapping tail feathers. Each has a pale base,
    // dark terminal bar and a slightly rounded, separated tip.
    for(let k=-5;k<=5;k++) {
      const u=k*0.0112;
      tint.setHex(0x939ba9);
      const a=add(u*0.45,-0.009,-0.078);
      const b=add(u-0.007,-0.021,-0.163), c=add(u+0.007,-0.021,-0.163);
      tint.setHex(0x363841);
      const d=add(u*1.14-0.006,-0.027,-0.198+u*u*3), f=add(u*1.14+0.006,-0.027,-0.198+u*u*3);
      idx.push(a,c,b,b,c,d,c,f,d);
    }
    for(const sign of [-1,1]) {
      oval(0.028*sign,0.066,0.117,0.0044,0.0059,0.0062,0xd58435);
      oval(0.031*sign,0.0664,0.118,0.0022,0.0032,0.0033,0x161420);
      // Red tarsi, three forward toes and one behind. Rotate the
      // whole leg at the hip as it tucks into the lower plumage.
      const leg=sign*0.022;
      const hinge=(u:number,v:number,w:number,r:number) => {
        const base=pos.length/3;
        for (let j=0;j<5;j++) {
          const a=j*Math.PI*0.4;
          add(u+Math.cos(a)*r,v,w+Math.sin(a)*r,2);
        }
        return base;
      };
      const join=(a:number,b:number)=>{
        for (let k=0;k<5;k++) {
          const n=(k+1)%5;
          idx.push(a+k,a+n,b+k,a+n,b+n,b+k);
        }
      };
      tint.setHex(0xb55d57);
      const hip=hinge(leg,-0.028,-0.028,0.0065);
      const knee=hinge(leg*1.23,-0.057,-0.044,0.0048);
      tint.setHex(0xdb6057);
      const foot=hinge(leg*1.31,-0.089,-0.014,0.004);
      join(hip,knee);join(knee,foot);
      for (const d of [-1,0,1,2]) {
        const u=leg*1.31+(d===2?0:d*0.014);
        const w=d===2?-0.029:0.011-0.006*Math.abs(d);
        const a=add(u-0.0015,-0.093,w,2),b=add(u+0.0015,-0.092,w,2);
        const c=add(u,-0.097,w+0.002,2);
        idx.push(foot,a,b,foot+2,b,c,foot+4,c,a);
      }

      // Arched coverts over the shoulder and wrist with two transverse
      // bars. Each row of skin joins its neighbour without a crack.
      const feather = (u:number,v:number,w:number,flex=0,detail=1) => add(u*sign,v,w,1,flex,detail);
      const band = rose ? 0x6e514e : 0x484d59;
      const mantle = pied?0xf1eee8:rose?0xdccdc3:0xd0d6de;
      const rows = [[0.028,belly],[0.063,mantle],[0.085,mantle],[0.094,band],[0.105,band],
        [0.112,mantle],[0.137,mantle],[0.143,band],[0.156,band],[0.166,mantle],[0.189,mantle]] as const;
      const chord=9;
      for (const [u,color] of rows) {
        const first=pos.length/3;
        tint.setHex(color);
        for(let k=0;k<=chord;k++) {
          const t=k/chord, reach=(u-0.028)/0.161;
          const rise=0.034+0.021*Math.sin(reach*2.65);
          const sweep=0.074+0.031*reach;
          const a=feather(u+0.018*t, rise+0.016*Math.sin(Math.PI*t)-0.029*t,
            sweep-(0.148+0.078*reach)*t,t*0.22,1-0.065*(k%2));
          if (k && u!==rows[0][0]) {
            const b=a-chord-1;
            idx.push(b-1,a-1,b,b,a-1,a);
          }
        }
      }
      // The outer primaries stand apart at their tips. The shorter
      // inner ones overlap like shingles and meet the tail.
      for(let k=0;k<=12;k++) {
        const t=k/12;
        const root=0.174-0.104*Math.pow(t,3);
        const w=0.091-0.197*t;
        const angle=-0.148+t*1.79;
        const tip=0.102+(0.235+0.005*Math.sin(k*2.43+0.48*i))*Math.cos(angle);
        const end=0.044-0.203*Math.sin(angle);
        const breadth=0.023+0.005*t;
        const narrow=k<4?0.535:k<7?0.65:0.87;
        const dx=Math.sin(angle)*breadth, dz=Math.cos(angle)*breadth;
        const h=0.049-0.036*t;
        tint.setHex(mantle);
        const a=feather(root,h,w+0.018,0.12);
        const b=feather(root,h-0.006,w-0.021,0.11,0.58);
        const mx=root+(tip-root)*0.69, mz=w+(end-w)*0.69;
        tint.setHex(pied?0xe2ded4:rose?0xbaaba3:0xa5afbc);
        const c=feather(mx+dx, h-0.004,mz+dz,0.61,0.76);
        const d=feather(mx,h,mz,0.60,1.23);
        const f=feather(mx-dx,h-0.008,mz-dz,0.65,0.56);
        tint.setHex(k<7?0x54515b:0x646576);
        const g=feather(tip+dx*narrow,h-0.023,end+dz*narrow,1);
        const j=feather(tip-dx*narrow,h-0.026,end-dz*narrow,1,0.69);
        const l=feather(tip+0.005*Math.cos(angle),h-0.026,end-0.005*Math.sin(angle),1);
        idx.push(a,c,d,a,d,b,b,d,f,c,g,d,d,g,j,d,j,f,g,l,j);
      }
    }
  }
  eye.dispose();
  const geo=new BufferGeometry();
  geo.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));
  geo.setAttribute('color',new BufferAttribute(new Float32Array(rgb),3));
  geo.setAttribute('hinge',new BufferAttribute(new Float32Array(joints),4));
  geo.setAttribute('roost',new BufferAttribute(new Float32Array(offsets),4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** One opaque draw for all the birds. Their shoulders lead their
 * wrists, the pinions lag both, and the feet tuck as the flock parts.
 * The field for the wet street also lights the feather undersides. */
export function flockMesh(ctx: GameContext, air: Air, pose: Node<'mat4'>) {
  const mat = new NodeMaterial(), kit=ctx.light.kit;
  mat.name='fx.flock';
  mat.fog=false;
  mat.side=DoubleSide;
  const colour=varying(vec3(0),'plumage'), local=varying(vec3(0),'barbs');
  mat.positionNode=Fn(()=>{
    const hinge=attribute('hinge','vec4'), root=attribute('roost','vec4');
    const wing=hinge.x.equal(1), leg=hinge.x.equal(2), collar=hinge.x.equal(3);
    const part=positionGeometry, origin=pose.mul(vec4(0,0,0,1)).xyz;
    const dist=air.outlets().z.sub(origin.z);
    const stable=origin.z.sub(air.trail.origin.z);
    const variant=sin(stable.mul(0.47).add(hinge.z)).toVar();
    const p=air.water.x.mul(hinge.w.mul(0.527).add(34.6)).add(hinge.z).add(variant.mul(1.73));
    const alert=smoothstep(1.52,6.7,dist.add(variant.mul(0.85))).oneMinus();
    const away=smoothstep(0.64,5.1,dist.negate());
    const turn=root.x.sign().mul(alert.mul(0.52).add(away.mul(0.7))).add(variant.mul(0.46));
    const beat=sin(p.sub(hinge.y.mul(0.87)).sub(part.x.abs().mul(1.16)));
    const angle=beat.mul(0.68).add(0.093).add(hinge.y.mul(-0.13)).mul(part.x.sign());
    const span=part.x.sub(part.x.sign().mul(0.031));
    const dx=span.mul(cos(angle).sub(1)).sub(part.y.sub(0.033).mul(sin(angle)));
    const dy=span.mul(sin(angle)).add(part.y.sub(0.033).mul(cos(angle).sub(1)));
    // The leading edge pitches into the stroke. Some of the chord
    // stays visible from the pilot's raised eye, even on a glide.
    const chord=part.z.mul(sin(p).mul(0.04).sub(0.117));
    const fly=part.add(vec3(dx,dy.add(chord),hinge.y.mul(cos(p)).mul(0.019)));
    const tuck=alert.mul(1.32).add(sin(hinge.z).mul(0.23)).add(0.29);
    const legY=part.y.add(0.028), legZ=part.z.add(0.028);
    const foot=vec3(part.x,legY.mul(cos(tuck)).sub(legZ.mul(sin(tuck))).sub(0.028),
      legY.mul(sin(tuck)).add(legZ.mul(cos(tuck))).sub(0.028));
    const yaw=(v:V3)=>vec3(v.x.mul(cos(turn)).add(v.z.mul(sin(turn))),v.y,v.z.mul(cos(turn)).sub(v.x.mul(sin(turn))));
    const body=yaw(select(wing,fly,select(leg,foot,part)));
    // During approach keep the moving flock inside the band's half
    // width. Only after clearing the courier do they fly to the sides.
    const lean=alert.mul(0.145).mul(root.x.abs().oneMinus()).add(away.mul(1.24));
    const startle=vec3(lean.mul(root.x.sign()),away.mul(0.46).add(cos(p).mul(0.013)),sin(p.mul(0.083)).mul(0.019));
    const point=pose.mul(vec4(root.xyz.add(body).add(startle),1)).xyz.toVar();
    const n=normalGeometry;
    const fan=vec3(n.x.mul(cos(angle)).sub(n.y.mul(sin(angle))),n.x.mul(sin(angle)).add(n.y.mul(cos(angle))),n.z);
    const skyward=select(fan.y.lessThan(0),fan.negate(),fan);
    const shin=vec3(n.x,n.y.mul(cos(tuck)).sub(n.z.mul(sin(tuck))),n.y.mul(sin(tuck)).add(n.z.mul(cos(tuck))));
    const normal=normalize(yaw(select(wing,skyward,select(leg,shin,n))).add(vec3(0,0.001,0)));
    const eye=normalize(cameraPosition.sub(point));
    const underside=wing.and(dot(normal,eye).lessThan(0));
    const light=kit ? kit.irradiance(point,normalize(normal.add(vec3(0,0.51,0)))) as V3 : vec3(0.18);
    const sky=kit ? kit.sky(vec3(0,1,0)) as V3 : vec3(0.12);
    const bounce=kit ? kit.scatter(point,eye) as V3 : vec3(0.02);
    const base=attribute('color','vec3');
    const sheen=dot(eye,normal).abs().oneMinus().pow2();
    const iridescent=base.add(vec3(0.129,0.076,0.194).mul(sheen));
    const under=mix(base,vec3(0.88,0.86,0.81),float(0.142));
    const feather=select(collar,iridescent,select(underside,under,base));
    const direct=light.mul(0.48).add(sky.mul(normal.y.max(0).mul(0.13).add(0.071))).add(bounce.mul(1.17));
    // Darken the inside of the wrist and the breast underneath
    // the spread wing. At a distance the separate bright edges of
    // the primaries disappear below a pixel. Fold that light back
    // into the mantle as the individual shafts become unresolved.
    const far=smoothstep(3.9,12.7,cameraPosition.sub(point).length());
    const shoulder=smoothstep(0.018,0.088,part.x.abs()).mul(0.423).add(0.569);
    const volume=normal.y.mul(0.28).add(0.709);
    const occlusion=select(wing,shoulder,select(leg,float(0.75),volume));
    const exposure=select(wing,far.mul(1.82).add(0.83),far.mul(0.85).add(0.88));
    const veil=sky.mul(0.28).add(bounce.mul(1.12));
    const edge=select(wing,far.mul(0.28).add(0.02),float(0));
    const lit=feather.mul(direct).mul(exposure).mul(occlusion);
    colour.assign(lit.add(veil.mul(edge)).max(vec3(0)));
    local.assign(part);
    return point;
  })();
  mat.fragmentNode=Fn(()=>{
    // Short, staggered lines in the direction of the barbs. Average
    // them out beyond the close lens to avoid a shimmer in motion.
    const u=local.x.abs(), v=local.y, w=local.z;
    const cell=w.mul(39).sub(u.mul(12.5)).add(v.mul(27.6)).toVar();
    const shaft=u.mul(105.2).add(w.mul(81.3)).add(v.mul(46.1)).toVar();
    const vane=cell.fract().sub(0.5).abs().mul(2);
    const grain=sin(shaft.mul(6.28).add(sin(cell.mul(8.2)).mul(1.4)));
    const broad=smoothstep(0.21,0.65,fwidth(cell)).oneMinus().mul(vane.sub(0.5)).mul(0.221);
    const fine=smoothstep(0.08,0.54,fwidth(shaft)).oneMinus().mul(grain).mul(0.067);
    return vec4(colour.mul(broad.add(fine).add(1)),1);
  })();
  const bird = new Mesh(flockGeometry(),mat);
  bird.name=mat.name;
  return bird;
}
