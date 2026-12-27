// Brings the baked light of the street into the game and keeps it where the street stands.
import type { BlockId, CrossingId, GameContext } from '../contracts';
import { MIDDLES } from '../materials/ground';
import type { Field } from './field';
import { type LoopInfo, Probes } from './probes';

const FOLDER = 'light/loop';

export class Baked {
  /** Metres from the beginning of the ring to each part of the street. */
  private readonly begins = new Map<BlockId | CrossingId, number>();

  async load({ assets, layout }: GameContext, field: Field): Promise<void> {
    const info = await assets.json<LoopInfo>(`${FOLDER}/info.json`, 'first');
    let at = 0;
    for (const [name, { length }] of [['canalGrand', layout.blocks.canalGrand], ['grand', layout.crossings.grand], ['broomeSpring', layout.blocks.broomeSpring], ['spring', layout.crossings.spring]] as const) { this.begins.set(name, at); at += length; }
    field.probes = await Probes.load(assets, FOLDER, info, field.sky.shade, field.sky.weight, field.burning, layout.blocks.canalGrand.fronts.right, 24);
    field.probes.sky = field.sky.radiance;
    const { long } = field.probes;
    field.burning.lay(layout, this.begins, long);
    MIDDLES.value.set(this.begins.get('grand')! + layout.crossings.grand.length / 2, this.begins.get('spring')! + layout.crossings.spring.length / 2, long);
    if (Math.abs(long - at) > 0.05) console.error(`[light] the street is ${at.toFixed(1)} m round, its light was baked for ${long.toFixed(1)} m: art/light/loop.sh`);
  }
  /** Every picture. Any piece says where the ring lies: it comes round to all of them. */
  update(ctx: GameContext, field: Field): void {
    const piece = ctx.pieces[0], begin = piece && this.begins.get((piece.block ?? piece.crossing)!);
    if (piece && begin !== undefined) (field.probes.place.value as { set(x: number, y: number, z: number, w: number): void }).set(piece.entry.elements[14]! + begin, piece.entry.elements[13]!, 0, 0);
  }
}
