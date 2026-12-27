import type { Texture } from 'three';
import { createHazards } from './hazards';
import { pigeons, steam } from './models';
import type { FxModule } from '../contracts';
import { Air } from './air';
import { createJets } from './jets';
import { flowTexture } from './noise';
import { createSpray } from './spray';
import { gutters } from './gutter';

export function create(): FxModule {
  const air = new Air();
  let noise: Texture, jets: ReturnType<typeof createJets>, spray: ReturnType<typeof createSpray>;
  let stage: ReturnType<typeof createHazards>, runoff: ReturnType<typeof gutters>;
  let reset: () => void, shift: () => void;
  return {
    name: 'fx', air, hazards: [steam, pigeons],
    async init(ctx) {
      noise = flowTexture();
      jets = createJets(ctx, noise, air.pulse);
      spray = createSpray(ctx, air, noise);
      stage = createHazards(ctx, air, noise);
      runoff = gutters(ctx, air, noise);
      reset = ctx.events.on('runReset', () => { air.reset(); });
      shift = ctx.events.on('originShifted', ({ offset }) => air.shift(offset));
    },
    simulate(ctx, frame) {
      air.step(ctx, frame.time, frame.dt);
      spray.trail.step(air, ctx.originOffset, frame.frame, ctx.courier.speed);
    },
    render(ctx, frame) {
      air.draw(ctx, frame.time);
      jets.render(frame.time);
      spray.render(frame.time);
      stage.render(frame.time);
      runoff.render();
    },
    setQuality(q) { spray?.setQuality(q); runoff?.setQuality(q); },
    prepare(piece) { return stage.prepare(piece); },
    release(id) { stage.release(id); },
    dispose() { reset?.(); shift?.(); jets?.dispose(); spray?.dispose(); stage?.dispose(); runoff?.dispose(); noise?.dispose(); },
  };
}
