// Depth of field for the player's photograph, as a lens makes it: everything stands still, so every picture is taken from another point of the open
// aperture and all of them are laid over one another. Blur, bright rings and edges come out right everywhere, in puddles and panes too.
import { type PerspectiveCamera, Vector3 } from 'three';
import type { PhotoState } from '../contracts';

/** So many pictures make the whole aperture. After that each new one only takes the place of an old one. */
const ENOUGH = 320;
/** How far lens and picture may creep and still count as standing: 0.2 mm. The lens of the photo mode comes to rest slowly. */
const REST = 2e-4;
const across = new Vector3(), up = new Vector3();

export class Aperture {
  private readonly was = new Float64Array(32);
  private readonly place = new Vector3();
  private readonly shape = [0, 0];
  /** Radius of the opening and 1 / distance in focus, both in metres: how soft a thing at another distance is. */
  readonly lens = [0, 0] as [number, number];
  private open = 0;
  private wide = 0;
  private seen = 0;

  /** Before anything is drawn. Gives the share of this picture in the finished one: 1 when the lens has moved, null outside of the photo mode. */
  begin(camera: PerspectiveCamera, photo: PhotoState | undefined): number | null {
    if (!photo?.on) { this.open = 0; return null; }
    const { was } = this, m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    let moved = this.open === 0;
    for (let i = 0; i < 16; i++) if (Math.abs(m[i]! - was[i]!) > REST || Math.abs(p[i]! - was[16 + i]!) > REST) moved = true;
    if (moved) {
      for (let i = 0; i < 16; i++) { was[i] = m[i]!; was[16 + i] = p[i]!; }
      this.open = 1;
      this.wide = -1;
    }
    this.place.copy(camera.position);
    this.shape[0] = p[8]!;
    this.shape[1] = p[9]!;
    if (moved) return 1;
    // 36 mm of film from side to side. The radius of the opening in metres.
    const mm = (18 * p[0]!), radius = mm / 2000 / Math.max(1, photo.aperture), focus = Math.max(0.2, photo.focus), now = radius + focus * 1e-3;
    // Another opening or another distance: what is there gives way quickly, without a jump, so that one sees what one turns.
    if (Math.abs(now - this.wide) > 1e-6) { if (this.wide >= 0) this.open = Math.min(this.open, 10); this.wide = now; }
    this.lens[0] = radius;
    this.lens[1] = 1 / focus;
    // The seeds of a sunflower, taken crosswise: any few of them lie evenly, and all together show no rows.
    const k = (++this.seen * 197) % ENOUGH, r = radius * Math.sqrt((k + 0.5) / ENOUGH), a = k * 2.399963229728653, x = r * Math.cos(a), y = r * Math.sin(a);
    camera.position.add(across.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(x)).add(up.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(y));
    camera.updateMatrixWorld(true);
    // What lies at the distance in focus stays where it is in the picture.
    p[8] = p[8]! - (p[0]! * x) / focus;
    p[9] = p[9]! - (p[5]! * y) / focus;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.open = Math.min(ENOUGH, this.open + 1);
    return 1 / (this.open + 1);
  }
  /** After it: the lens is as it was, for all others. */
  end(camera: PerspectiveCamera): void {
    if (!this.open) return;
    camera.position.copy(this.place);
    camera.updateMatrixWorld(true);
    camera.projectionMatrix.elements[8] = this.shape[0]!;
    camera.projectionMatrix.elements[9] = this.shape[1]!;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
}
