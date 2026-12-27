import { type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { GameContext, InterpolatedState, ShotSpec, StreetPiece } from '../contracts';
import list from '../../tools/shots.json';

export const shots = new Map<string, ShotSpec>((list as unknown as ShotSpec[]).map((s) => [s.name, s]));

/** Full-frame equivalent: 36 mm across the width of the picture. */
export function setFocalLength(camera: PerspectiveCamera, mm: number): void {
  const fov = (2 * Math.atan(18 / mm / camera.aspect) * 180) / Math.PI;
  if (Math.abs(camera.fov - fov) > 1e-6) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}
/** Puts the lens back in the middle after a match shot. */
export function straighten(camera: PerspectiveCamera): void {
  if (camera.view?.enabled) camera.clearViewOffset();
}

const origin = new Vector3(), target = new Vector3(), roll = new Quaternion(), ahead = new Vector3();

export const pieceAt = (pieces: ReadonlyArray<StreetPiece>, distance: number): StreetPiece | undefined =>
  pieces.find((p) => distance >= p.startDistance && distance < p.startDistance + p.length) ?? pieces[0];

/** Puts the camera where a shot says: x right, y up from the road, z ahead. The street runs straight to -Z. */
export function placeShotCamera(camera: PerspectiveCamera, shot: ShotSpec, she: InterpolatedState, ctx: Pick<GameContext, 'pieces' | 'street'>): void {
  let distance = she.distance;
  if (shot.space === 'street') distance = shot.at ?? 0;
  if (shot.space === 'block') {
    const piece = ctx.pieces.find((p) => p.block === shot.block);
    if (!piece) throw new Error(`shot "${shot.name}": the block ${shot.block} is not standing`);
    distance = piece.startDistance + (shot.at ?? 0);
  }
  origin.set(0, ctx.street.roadHeight(distance), she.position.z + (she.distance - distance));
  if (shot.space === 'courier') origin.copy(she.position);
  if (shot.space === 'road') origin.x = she.position.x;
  const place = (v: readonly [number, number, number], out: Vector3) => out.set(origin.x + v[0], origin.y + v[1], origin.z - v[2]);
  place(shot.position, camera.position);
  place(shot.target, target);
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  if (shot.rollDegrees) camera.quaternion.multiply(roll.setFromAxisAngle(ahead.set(0, 0, 1), (shot.rollDegrees * Math.PI) / 180));
  setFocalLength(camera, shot.focalLengthMm);
  if (shot.shiftY) camera.setViewOffset(1000 * camera.aspect, 1000, 0, -1000 * shot.shiftY, 1000 * camera.aspect, 1000);
  else straighten(camera);
  camera.updateMatrixWorld();
}
