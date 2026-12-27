import { CylinderGeometry, InstancedBufferGeometry, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import { cameraPosition, instanceIndex, positionGeometry, renderGroup, uniformArray, varying, vec4 } from 'three/tsl';
import type { NodeMaterial } from 'three/webgpu';

/** Two gimbals, one draw. Work in each cylinder's unscaled coordinates
 * for the ray tests. Each corner knows where the eye is in that cylinder
 * and carries it to the fragment along with the original vertex. */
export function twin(segments: number, capacity = 2) {
  const geo = new CylinderGeometry(1, 1, 1, segments).translate(0, 0.5, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', geo.getAttribute('position'));
  geometry.setIndex(geo.getIndex());
  geometry.instanceCount = 2;
  const pose = Array.from({length: capacity}, () => new Matrix4());
  const back = Array.from({length: capacity}, () => new Matrix4());
  const along = uniformArray<'mat4'>(pose, 'mat4').setGroup(renderGroup).element(instanceIndex);
  const inverse = uniformArray<'mat4'>(back, 'mat4').setGroup(renderGroup).element(instanceIndex);
  const scale = new Vector3();
  return {
    aft: varying(inverse.mul(vec4(0, 0, 1, 0)).xz),
    eye: varying(inverse.mul(vec4(cameraPosition, 1)).xyz),
    mouth: varying(along.mul(vec4(0, 0, 0, 1)).xyz),
    local: varying(positionGeometry),
    make(material: NodeMaterial, layer: number, order: number) {
      material.positionNode = along.mul(vec4(positionGeometry, 1)).xyz;
      const mesh = new Mesh(geometry, material);
      mesh.name = material.name;
      mesh.renderOrder = order;
      mesh.layers.set(layer);
      mesh.frustumCulled = false;
      return mesh;
    },
    set(i: number, source: Object3D, radius: number, length: number, drift = 0) {
      const m = pose[i]!;
      m.compose(source.position, source.quaternion, scale.set(radius, length, radius));
      m.elements[6] += drift;
      back[i]!.copy(m).invert();
    },
  };
}
