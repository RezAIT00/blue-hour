import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import type { CameraModule } from '../../contracts';
import { setFocalLength, straighten } from '../shots';

/** Three quarters from behind on the left, looking down the street. */
export const camera = (): CameraModule => {
  const target = new Vector3();
  let height = 0;
  return {
    name: 'camera', init: async () => {}, dispose() {},
    render(ctx, f) {
      const { position: p, distance } = ctx.interpolated, c = ctx.camera as PerspectiveCamera, road = ctx.street.roadHeight(distance), over = p.y - road;
      height = f.time < 0.05 ? over : height + (over - height) * (1 - Math.exp(-f.renderDt * 3));
      c.position.set(p.x - 4.4, road + 1.5 + height * 0.62, p.z + 5.6);
      c.up.set(0, 1, 0);
      c.lookAt(target.set(p.x + 1.1, road + 1.4 + height * 0.8, p.z - 9));
      straighten(c);
      setFocalLength(c, 26);
      c.updateMatrixWorld();
    },
  };
};
