// Offline modelling tools. Input and output axes are D1 game space (+Y up, -Z ahead).
import { BoxGeometry, Color, CylinderGeometry, Matrix4, Quaternion, Vector3, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const up = new Vector3(0, 1, 0);
export const v = (x) => new Vector3(...x);
export const orient = (axis, radians) => new Quaternion().setFromAxisAngle(v(axis), radians);
export const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], signs = [-1, 1];
export const delta = (a, b) => v(b).sub(v(a));
export const along = (a, b) => new Quaternion().setFromUnitVectors(up, delta(a, b).normalize());
export const mid = (a, b) => v(a).lerp(v(b), 0.5).toArray();
export const root = path.resolve(import.meta.dirname, '../..');
export class Builder {
  records = new Map();
  // One primitive per moving piece, per material. Vertex colour is linear albedo * local occlusion.
  add(name, geom, hex, centre, rot, decorate) {
    const r = this.records.get(name) ?? { xyz: [], n: [], uv: [], rgb: [], index: [] };
    this.records.set(name, r);
    const first = r.xyz.length/3;
    const { position: pos, normal, uv } = geom.attributes, color = new Color(hex);
    for (let i = 0; i < pos.count; i++) {
      const p = new Vector3().fromBufferAttribute(pos, i), n = new Vector3().fromBufferAttribute(normal, i);
      const c = color.clone(), st = [uv.getX(i), 1 - uv.getY(i)];
      if (decorate) decorate(p, n, c, st);
      if (rot) { p.applyQuaternion(rot); n.applyQuaternion(rot); }
      r.xyz.push(p.x+centre[0], p.y+centre[1], p.z+centre[2]);
      r.n.push(n.x,n.y,n.z);
      r.uv.push(...st);
      r.rgb.push(c.r,c.g,c.b);
    }
    if (geom.index) for (const idx of geom.index.array) r.index.push(first+idx);
    else for (let idx=0; idx<pos.count; idx++) r.index.push(first+idx);
  }
  box(name, col, centre, size, rot, bevel=0, decorate) {
    const geo = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new BoxGeometry(...size);
    this.add(name, geo, col, centre, rot, decorate);
  }
  rail(name, col, a, b, width, depth=width, bevel=0) {
    this.box(name, col, mid(a,b), [width,delta(a,b).length(),depth], along(a,b), bevel);
  }
  rod(name, col, a, b, radius, seg=10, top=radius, open=false, decorate) {
    this.add(name, new CylinderGeometry(top,radius,delta(a,b).length(),seg,1,open), col, mid(a,b), along(a,b), decorate);
  }
  ring(name, col, centre, r, tube, rot, count=20, sides=6, arc=2*Math.PI) {
    this.add(name, new TorusGeometry(r, tube, sides, count, arc), col, centre, rot);
  }
  async save(file, {plain=false}={}) {
    const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
    const attr = (type, values, ArrayType=Float32Array) =>
      doc.createAccessor().setBuffer(buf).setType(type).setArray(new ArrayType(values));
    let triangles = 0;
    for (const [name, data] of this.records) {
      const { xyz, n, uv, rgb, index } = data;
      const prim = doc.createPrimitive().setAttribute('POSITION',attr('VEC3',xyz))
        .setAttribute('NORMAL',attr('VEC3',n));
      // Local triplanar steel, glass, tyres and ceramic parts have no UV
      // samplers. Keep their normals and painted corners, omit the dead UVs.
      if(plain || name==='basket_webbing' || name==='stage_webbing' || /_(carPaint|glass|paper)$/.test(name) || file.endsWith('cargo.glb')&&/_(timber|webbing)$/.test(name))
        prim.setAttribute('TEXCOORD_0',attr('VEC2',uv));
      if(data.arm) {
        data.arm.length=2*xyz.length/3;
        prim.setAttribute('_ARM',attr('VEC2',data.arm,Int16Array).setNormalized(true));
      }
      prim.setAttribute('COLOR_0',attr('VEC3',rgb)).setIndices(attr('SCALAR',index,Uint32Array));
      scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
      console.log(name.padEnd(22), index.length / 3);
      triangles += index.length / 3;
    }
    await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
    const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
      .registerDependencies({ 'meshopt.encoder':MeshoptEncoder, 'meshopt.decoder':MeshoptDecoder });
    if (plain) {
      for(const node of scene.listChildren()) {
        node.getMesh().listPrimitives()[0].setMaterial(doc.createMaterial(node.getName()).setMetallicFactor(0).setRoughnessFactor(.75));
      }
      await doc.transform(weld(),prune({keepAttributes:true}),dedup());
    } else await doc.transform(weld(), prune({keepAttributes:true}), dedup(),
      meshopt({ encoder: MeshoptEncoder, level:'high',
        // All mirror proxies must decode with the corresponding full instance matrix.
        quantizationVolume: file.endsWith('works.glb') ? 'mesh' : 'scene', quantizePosition:15, quantizeNormal:10, quantizeTexcoord:16, quantizeColor:8 }));
    const filename = path.join(root, file);
    fs.mkdirSync(path.dirname(filename), { recursive:true });
    const content=Buffer.from(await io.writeBinary(doc));
    // Another view may still be serving this exact blocker. Leave matching
    // files alone, and publish only complete GLBs for newly opened views.
    if(!fs.existsSync(filename)||!content.equals(fs.readFileSync(filename))) {
      const pending=path.join(root,'out/S3','next-'+process.pid+'-'+path.basename(filename));
      fs.mkdirSync(path.dirname(pending),{recursive:true});
      fs.writeFileSync(pending,content);
      fs.renameSync(pending,filename);
    }
    console.log(file, triangles, 'triangles', fs.statSync(filename).size, 'bytes');
  }
}
